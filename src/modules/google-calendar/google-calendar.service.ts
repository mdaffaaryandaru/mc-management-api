import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'crypto';
import { type Auth, type calendar_v3, google } from 'googleapis';
import { Model, Types } from 'mongoose';
import {
  EventCategory,
  EventCategoryDocument,
} from '../event-categories/entities/event-category.entity';
import {
  EventInvoice,
  EventInvoiceDocument,
  EventInvoiceStatus,
  EventReminder,
  ReminderUnit,
} from '../events-invoices/entities/event-invoice.entity';
import { parseEventTimeSlot } from '../events-invoices/event-time.util';
import {
  GoogleCalendarAuthUrlQueryDto,
  UpdateGoogleCalendarSettingsDto,
} from './dtos/google-calendar.dto';
import {
  GoogleCalendarConnection,
  GoogleCalendarConnectionDocument,
} from './entities/google-calendar-connection.entity';
import {
  GoogleCalendarEventLink,
  GoogleCalendarEventLinkDocument,
} from './entities/google-calendar-event-link.entity';
import {
  decryptGoogleToken,
  encryptGoogleToken,
  signGoogleOAuthState,
  verifyGoogleOAuthState,
} from './google-calendar-crypto.util';

const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

const STATUS_LABEL_ID: Record<EventInvoiceStatus, string> = {
  PAID: 'Lunas',
  DP: 'DP / Sebagian',
  UNPAID: 'Belum Bayar',
  DRAFT: 'Draft',
  CANCELLED: 'Dibatalkan',
};

export interface GoogleCalendarOption {
  id: string;
  summary: string;
  primary: boolean;
}

export interface GoogleCalendarStatusResponse {
  configured: boolean;
  redirectUri: string;
  connected: boolean;
  googleEmail: string | null;
  googleName: string | null;
  calendarId: string;
  calendarSummary: string;
  twoWayEnabled: boolean;
  autoPushEvents: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface DashboardGoogleCalendarSyncMeta {
  configured: boolean;
  connected: boolean;
  twoWayEnabled: boolean;
  autoPushEvents: boolean;
  googleEmail: string | null;
  calendarSummary: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface DashboardGoogleCalendarEvent {
  id: string;
  googleEventId: string;
  title: string;
  description: string;
  location: string;
  eventDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  htmlLink: string;
  calendarSummary: string;
}

export interface EventInvoiceSyncPayload {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientPhone: string;
  eventName: string;
  eventDate: string;
  eventTime: string;
  venue: string;
  status: EventInvoiceStatus;
  mainPackageName: string;
  eventCategoryName?: string;
  reminders?: EventReminder[];
}

const GOOGLE_CALENDAR_MAX_REMINDER_MINUTES = 40320; // 4 weeks (Google Calendar API limit)

export function toGoogleCalendarReminderMinutes(
  value: number,
  unit: ReminderUnit,
): number {
  const safeValue = Math.max(0, Math.round(Number(value) || 0));
  const multiplier: Record<ReminderUnit, number> = {
    minutes: 1,
    hours: 60,
    days: 1440,
    weeks: 10080,
    months: 43200,
  };
  const totalMinutes = safeValue * (multiplier[unit] ?? 1440);
  return Math.min(GOOGLE_CALENDAR_MAX_REMINDER_MINUTES, totalMinutes);
}

function jakartaTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function formatJakartaDate(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function formatJakartaTime(date: Date): string {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return formatted === '24:00' ? '00:00' : formatted;
}

function formatJakartaOffsetDateTime(
  isoDate: string,
  totalMinutes: number,
): string {
  const dayOffset = Math.floor(totalMinutes / 1440);
  const modMinutes = ((totalMinutes % 1440) + 1440) % 1440;
  const targetDate =
    dayOffset === 0 ? isoDate : shiftIsoDate(isoDate, dayOffset);
  const hours = String(Math.floor(modMinutes / 60)).padStart(2, '0');
  const mins = String(modMinutes % 60).padStart(2, '0');
  return `${targetDate}T${hours}:${mins}:00+07:00`;
}

function extractGoogleErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const errObj = error as {
    code?: unknown;
    status?: unknown;
    response?: { status?: unknown; data?: { error?: unknown } };
  };
  if (typeof errObj.status === 'number') return errObj.status;
  if (typeof errObj.code === 'number') return errObj.code;
  if (typeof errObj.response?.status === 'number') {
    return errObj.response.status;
  }
  return undefined;
}

function extractGoogleErrorMessage(error: unknown): string {
  if (error && typeof error === 'object') {
    const gaxios = error as {
      message?: unknown;
      response?: {
        data?: { error?: unknown; error_description?: unknown };
      };
    };
    const desc = gaxios.response?.data?.error_description;
    const errCode = gaxios.response?.data?.error;
    if (typeof desc === 'string' && desc.trim()) {
      return typeof errCode === 'string' && errCode.trim()
        ? `${errCode}: ${desc}`
        : desc;
    }
    if (typeof errCode === 'string' && errCode.trim()) {
      return errCode;
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  if (error && typeof error === 'object') {
    const record = error as { message?: unknown };
    if (typeof record.message === 'string') return record.message;
  }
  return 'Gagal berkomunikasi dengan Google Calendar.';
}

@Injectable()
export class GoogleCalendarService {
  private readonly logger = new Logger(GoogleCalendarService.name);

  constructor(
    private readonly configService: ConfigService,
    @InjectModel(GoogleCalendarConnection.name)
    private readonly connectionModel: Model<GoogleCalendarConnectionDocument>,
    @InjectModel(GoogleCalendarEventLink.name)
    private readonly eventLinkModel: Model<GoogleCalendarEventLinkDocument>,
    @InjectModel(EventInvoice.name)
    private readonly eventInvoiceModel: Model<EventInvoiceDocument>,
    @InjectModel(EventCategory.name)
    private readonly eventCategoryModel: Model<EventCategoryDocument>,
  ) {}

  private getCryptoSecret(): string {
    return (
      this.configService.get<string>('GOOGLE_TOKEN_ENCRYPTION_KEY')?.trim() ||
      this.configService.get<string>('NIK_ENCRYPTION_KEY')?.trim() ||
      this.configService.get<string>('JWT_ACCESS_SECRET')?.trim() ||
      'mc-management-google-calendar-fallback-secret'
    );
  }

  private getOAuthConfig(requestBaseUrl?: string): {
    configured: boolean;
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  } {
    const clientId =
      this.configService.get<string>('GOOGLE_CLIENT_ID')?.trim() || '';
    const clientSecret =
      this.configService.get<string>('GOOGLE_CLIENT_SECRET')?.trim() || '';
    const configuredRedirect =
      this.configService.get<string>('GOOGLE_REDIRECT_URI')?.trim() || '';

    const fallbackPort =
      this.configService.get<string>('PORT')?.trim() || '3001';
    const base =
      requestBaseUrl?.replace(/\/$/, '') || `http://localhost:${fallbackPort}`;
    const redirectUri =
      configuredRedirect || `${base}/api/v1/google-calendar/callback`;

    return {
      configured: Boolean(clientId && clientSecret),
      clientId,
      clientSecret,
      redirectUri,
    };
  }

  private getAllowedFrontendOrigins(): string[] {
    const fromEnv = [
      this.configService.get<string>('GOOGLE_FRONTEND_URL') ?? '',
      this.configService.get<string>('CORS_ORIGIN') ?? '',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]
      .join(',')
      .split(',')
      .map((item) => item.trim().replace(/\/$/, ''))
      .filter(Boolean);

    return Array.from(new Set(fromEnv));
  }

  private resolveSafeFrontendOrigin(requested?: string): string {
    const allowed = this.getAllowedFrontendOrigins();
    const cleaned = requested?.trim().replace(/\/$/, '');
    if (cleaned && allowed.includes(cleaned)) {
      return cleaned;
    }
    return allowed[0] || 'http://localhost:3000';
  }

  protected createOAuthClient(redirectUri?: string): Auth.OAuth2Client {
    const cfg = this.getOAuthConfig();
    return new google.auth.OAuth2(
      cfg.clientId,
      cfg.clientSecret,
      redirectUri || cfg.redirectUri,
    );
  }

  protected createCalendarClient(
    auth: Auth.OAuth2Client,
  ): calendar_v3.Calendar {
    return google.calendar({ version: 'v3', auth });
  }

  protected async fetchGoogleUserProfile(
    auth: Auth.OAuth2Client,
  ): Promise<{ email: string; name: string }> {
    const oauth2 = google.oauth2({ version: 'v2', auth });
    const res = await oauth2.userinfo.get();
    const email = res.data.email?.trim().toLowerCase() || '';
    if (!email) {
      throw new BadRequestException(
        'Akun Google tidak menyertakan alamat email.',
      );
    }
    return {
      email,
      name: res.data.name?.trim() || email,
    };
  }

  async getStatus(
    userId: string,
    requestBaseUrl?: string,
  ): Promise<GoogleCalendarStatusResponse> {
    const oauth = this.getOAuthConfig(requestBaseUrl);
    if (!Types.ObjectId.isValid(userId)) {
      return {
        configured: oauth.configured,
        redirectUri: oauth.redirectUri,
        connected: false,
        googleEmail: null,
        googleName: null,
        calendarId: 'primary',
        calendarSummary: 'Kalender Utama',
        twoWayEnabled: true,
        autoPushEvents: true,
        lastSyncedAt: null,
        lastError: null,
      };
    }

    const conn = await this.connectionModel
      .findOne({ userId: new Types.ObjectId(userId) })
      .lean();

    if (!conn) {
      return {
        configured: oauth.configured,
        redirectUri: oauth.redirectUri,
        connected: false,
        googleEmail: null,
        googleName: null,
        calendarId: 'primary',
        calendarSummary: 'Kalender Utama',
        twoWayEnabled: true,
        autoPushEvents: true,
        lastSyncedAt: null,
        lastError: null,
      };
    }

    return {
      configured: oauth.configured,
      redirectUri: oauth.redirectUri,
      connected: true,
      googleEmail: conn.googleEmail,
      googleName: conn.googleName || conn.googleEmail,
      calendarId: conn.calendarId || 'primary',
      calendarSummary: conn.calendarSummary || 'Kalender Utama',
      twoWayEnabled: Boolean(conn.twoWayEnabled),
      autoPushEvents: Boolean(conn.autoPushEvents),
      lastSyncedAt: conn.lastSyncedAt ? conn.lastSyncedAt.toISOString() : null,
      lastError: conn.lastError ?? null,
    };
  }

  createAuthUrl(
    userId: string,
    query?: GoogleCalendarAuthUrlQueryDto,
    requestBaseUrl?: string,
  ): { url: string; redirectUri: string } {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('Identitas pengguna tidak valid.');
    }
    const oauth = this.getOAuthConfig(requestBaseUrl);
    if (!oauth.configured) {
      throw new BadRequestException(
        'Google OAuth belum dikonfigurasi di server. Isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET pada file .env backend.',
      );
    }

    const frontendOrigin = this.resolveSafeFrontendOrigin(
      query?.frontendOrigin,
    );
    const popup = Boolean(query?.popup);

    const state = signGoogleOAuthState(
      {
        userId,
        frontendOrigin,
        popup,
        nonce: randomBytes(12).toString('hex'),
        exp: Date.now() + 30 * 60 * 1000,
      },
      this.getCryptoSecret(),
    );

    const client = this.createOAuthClient(oauth.redirectUri);
    const url = client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: true,
      scope: GOOGLE_SCOPES,
      state,
    });

    return {
      url,
      redirectUri: oauth.redirectUri,
    };
  }

  async handleOAuthCallback(
    query: { code?: string; state?: string; error?: string },
    requestBaseUrl?: string,
  ): Promise<{ redirectUrl: string }> {
    const defaultOrigin = this.resolveSafeFrontendOrigin();
    const statePayload = query.state
      ? verifyGoogleOAuthState(query.state, this.getCryptoSecret())
      : null;

    if (!statePayload || !Types.ObjectId.isValid(statePayload.userId)) {
      const msg = encodeURIComponent(
        'Sesi otorisasi Google tidak valid atau kedaluwarsa. Silakan ulangi dari dashboard.',
      );
      return {
        redirectUrl: `${defaultOrigin}/dashboard?gcal=error&message=${msg}`,
      };
    }

    const safeOrigin = this.resolveSafeFrontendOrigin(
      statePayload.frontendOrigin,
    );
    const popupFlag = statePayload.popup ? '1' : '0';

    if (query.error || !query.code) {
      const msg = encodeURIComponent(
        query.error === 'access_denied'
          ? 'Akses Google Calendar dibatalkan oleh pengguna.'
          : 'Kode otorisasi Google tidak diterima.',
      );
      return {
        redirectUrl: `${safeOrigin}/dashboard?gcal=error&message=${msg}&popup=${popupFlag}`,
      };
    }

    const oauth = this.getOAuthConfig(requestBaseUrl);
    if (!oauth.configured) {
      const msg = encodeURIComponent(
        'Konfigurasi Google OAuth di backend belum lengkap.',
      );
      return {
        redirectUrl: `${safeOrigin}/dashboard?gcal=error&message=${msg}&popup=${popupFlag}`,
      };
    }

    try {
      const client = this.createOAuthClient(oauth.redirectUri);
      const { tokens } = await client.getToken(query.code);
      client.setCredentials(tokens);

      if (typeof tokens.scope === 'string' && tokens.scope.trim().length > 0) {
        const grantedScopes = tokens.scope.split(/\s+/).filter(Boolean);
        const hasCalendarScope =
          grantedScopes.includes('https://www.googleapis.com/auth/calendar') ||
          grantedScopes.includes(
            'https://www.googleapis.com/auth/calendar.events',
          );
        if (!hasCalendarScope) {
          throw new Error(
            'Izin akses Google Calendar belum dicentang. Silakan hubungkan ulang dan centang kotak izin Google Calendar.',
          );
        }
      }

      const profile = await this.fetchGoogleUserProfile(client);
      const userObjectId = new Types.ObjectId(statePayload.userId);
      const existing = await this.connectionModel
        .findOne({ userId: userObjectId })
        .lean();

      const cryptoSecret = this.getCryptoSecret();
      const accessToken = tokens.access_token;
      if (!accessToken) {
        throw new Error('Access token Google tidak diterima.');
      }

      const encryptedAccessToken = encryptGoogleToken(
        accessToken,
        cryptoSecret,
      );
      const encryptedRefreshToken = tokens.refresh_token
        ? encryptGoogleToken(tokens.refresh_token, cryptoSecret)
        : (existing?.encryptedRefreshToken ?? null);

      const tokenExpiresAt =
        typeof tokens.expiry_date === 'number'
          ? new Date(tokens.expiry_date)
          : null;

      await this.connectionModel.updateOne(
        { userId: userObjectId },
        {
          $set: {
            userId: userObjectId,
            googleEmail: profile.email,
            googleName: profile.name,
            calendarId: existing?.calendarId || 'primary',
            calendarSummary: existing?.calendarSummary || 'Kalender Utama',
            twoWayEnabled: existing?.twoWayEnabled ?? true,
            autoPushEvents: existing?.autoPushEvents ?? true,
            encryptedAccessToken,
            encryptedRefreshToken,
            tokenExpiresAt,
            lastError: null,
          },
        },
        { upsert: true },
      );

      // Sinkronisasi awal non-blocking agar redirect kembali ke dashboard tetap instan.
      void this.syncAllEventsForUser(statePayload.userId).catch(
        (syncErr: unknown) => {
          this.logger.warn(
            `Sinkronisasi awal Google Calendar tertunda untuk user ${statePayload.userId}: ${extractGoogleErrorMessage(syncErr)}`,
          );
        },
      );

      return {
        redirectUrl: `${safeOrigin}/dashboard?gcal=connected&popup=${popupFlag}`,
      };
    } catch (error: unknown) {
      const message = extractGoogleErrorMessage(error);
      this.logger.error(`OAuth callback Google Calendar gagal: ${message}`);
      return {
        redirectUrl: `${safeOrigin}/dashboard?gcal=error&message=${encodeURIComponent(message)}&popup=${popupFlag}`,
      };
    }
  }

  async listUserCalendars(userId: string): Promise<GoogleCalendarOption[]> {
    const conn = await this.requireConnection(userId);
    const { calendar } = await this.getAuthorizedCalendar(conn);
    try {
      const res = await calendar.calendarList.list({
        minAccessRole: 'writer',
      });
      const items = res.data.items ?? [];
      return items
        .filter(
          (
            item,
          ): item is calendar_v3.Schema$CalendarListEntry & { id: string } =>
            Boolean(item.id),
        )
        .map((item) => ({
          id: item.primary ? 'primary' : item.id,
          summary: item.summary || item.id,
          primary: Boolean(item.primary),
        }));
    } catch (error: unknown) {
      await this.recordConnectionError(conn, error);
      throw new BadRequestException(
        `Gagal memuat daftar kalender Google: ${extractGoogleErrorMessage(error)}`,
      );
    }
  }

  async updateSettings(
    userId: string,
    dto: UpdateGoogleCalendarSettingsDto,
  ): Promise<GoogleCalendarStatusResponse> {
    const conn = await this.requireConnection(userId);

    if (typeof dto.twoWayEnabled === 'boolean') {
      conn.twoWayEnabled = dto.twoWayEnabled;
    }
    if (typeof dto.autoPushEvents === 'boolean') {
      conn.autoPushEvents = dto.autoPushEvents;
    }

    if (dto.calendarId && dto.calendarId.trim() !== conn.calendarId) {
      const nextCalendarId = dto.calendarId.trim();
      const calendars = await this.listUserCalendars(userId);
      const matched = calendars.find((c) => c.id === nextCalendarId);
      if (!matched) {
        throw new BadRequestException(
          'Kalender Google yang dipilih tidak ditemukan atau tidak memiliki akses tulis.',
        );
      }
      conn.calendarId = matched.id;
      conn.calendarSummary = matched.primary
        ? `Kalender Utama (${matched.summary})`
        : matched.summary;
      await this.eventLinkModel.deleteMany({ userId: conn.userId });
    }

    await conn.save();
    return this.getStatus(userId);
  }

  async disconnect(userId: string): Promise<GoogleCalendarStatusResponse> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('Identitas pengguna tidak valid.');
    }
    const userObjectId = new Types.ObjectId(userId);
    const conn = await this.connectionModel.findOne({ userId: userObjectId });

    if (conn) {
      try {
        const secret = this.getCryptoSecret();
        const client = this.createOAuthClient();
        const tokenToRevoke = conn.encryptedRefreshToken
          ? decryptGoogleToken(conn.encryptedRefreshToken, secret)
          : decryptGoogleToken(conn.encryptedAccessToken, secret);
        await client.revokeToken(tokenToRevoke);
      } catch {
        // Token mungkin sudah kedaluwarsa atau dicabut di Google
      }
      await this.connectionModel.deleteOne({ _id: conn._id });
    }

    await this.eventLinkModel.deleteMany({ userId: userObjectId });
    return this.getStatus(userId);
  }

  async syncAllEventsForUser(userId: string): Promise<{
    pushedCount: number;
    updatedCount: number;
    twoWayEnabled: boolean;
    lastSyncedAt: string;
  }> {
    const conn = await this.requireConnection(userId);
    const { calendar } = await this.getAuthorizedCalendar(conn);

    let pushedCount = 0;
    let updatedCount = 0;

    if (conn.autoPushEvents) {
      const minDateIso = shiftIsoDate(jakartaTodayIso(), -30);
      const [invoices, categories, existingLinks] = await Promise.all([
        this.eventInvoiceModel
          .find({
            status: { $ne: 'CANCELLED' },
            eventDate: { $gte: minDateIso },
          })
          .sort({ eventDate: 1 })
          .limit(200)
          .lean(),
        this.eventCategoryModel.find().lean(),
        this.eventLinkModel.find({ userId: conn.userId }).lean(),
      ]);

      const categoryMap = new Map(
        categories.map((c) => [c._id.toString(), c.name]),
      );
      const linkByInvoiceId = new Map(
        existingLinks.map((link) => [link.eventInvoiceId.toString(), link]),
      );

      try {
        const calendarId = conn.calendarId || 'primary';
        const remoteIdsByInvoice = await this.listMcGoogleEventIdsByInvoice(
          calendar,
          calendarId,
          minDateIso,
        );

        for (const inv of invoices) {
          const invId = inv._id.toString();
          const payload: EventInvoiceSyncPayload = {
            id: invId,
            invoiceNumber: inv.invoiceNumber,
            clientName: inv.clientName,
            clientPhone: inv.clientPhone,
            eventName: inv.eventName,
            eventDate: inv.eventDate,
            eventTime: inv.eventTime ?? '',
            venue: inv.venue,
            status: inv.status,
            mainPackageName: inv.mainPackageName ?? '',
            eventCategoryName: categoryMap.get(inv.eventCategoryId.toString()),
            reminders: inv.reminders ?? [],
          };

          const existingLink = linkByInvoiceId.get(invId);
          const knownIds = remoteIdsByInvoice.get(invId) ?? [];
          const outcome = await this.upsertGoogleEventForConnection(
            conn,
            calendar,
            payload,
            existingLink,
            knownIds,
          );
          if (outcome === 'created') pushedCount += 1;
          if (outcome === 'updated') updatedCount += 1;
        }
      } catch (err: unknown) {
        const rawMessage = extractGoogleErrorMessage(err);
        const status = extractGoogleErrorStatus(err);
        const isScopeError =
          status === 403 &&
          /insufficient|scope|permission/i.test(rawMessage);
        const friendlyMessage = isScopeError
          ? 'Izin akses Google Calendar belum lengkap. Silakan putuskan koneksi lalu hubungkan ulang dan centang semua izin Google Calendar.'
          : `Gagal menyinkronkan ke Google Calendar: ${rawMessage}`;

        conn.lastError = friendlyMessage;
        await conn.save();
        throw new BadRequestException(friendlyMessage);
      }
    }

    const now = new Date();
    conn.lastSyncedAt = now;
    conn.lastError = null;
    await conn.save();

    return {
      pushedCount,
      updatedCount,
      twoWayEnabled: Boolean(conn.twoWayEnabled),
      lastSyncedAt: now.toISOString(),
    };
  }

  async syncEventInvoiceMutation(
    payload: EventInvoiceSyncPayload,
    actingUserId?: string,
  ): Promise<void> {
    if (!Types.ObjectId.isValid(payload.id)) {
      return;
    }

    const eventInvoiceObjectId = new Types.ObjectId(payload.id);
    if (payload.status === 'CANCELLED') {
      await this.syncEventInvoiceRemoved(payload.id);
      return;
    }

    const existingLinks = await this.eventLinkModel
      .find({ eventInvoiceId: eventInvoiceObjectId })
      .lean();

    const targetUserIds = new Set<string>(
      existingLinks.map((link) => link.userId.toString()),
    );
    if (actingUserId && Types.ObjectId.isValid(actingUserId)) {
      targetUserIds.add(actingUserId);
    }

    if (targetUserIds.size === 0) {
      return;
    }

    const connections = await this.connectionModel.find({
      userId: {
        $in: Array.from(targetUserIds).map((id) => new Types.ObjectId(id)),
      },
      autoPushEvents: true,
    });

    for (const conn of connections) {
      try {
        const { calendar } = await this.getAuthorizedCalendar(conn);
        const link = existingLinks.find(
          (item) => item.userId.toString() === conn.userId.toString(),
        );
        await this.upsertGoogleEventForConnection(
          conn,
          calendar,
          payload,
          link,
        );
        conn.lastSyncedAt = new Date();
        conn.lastError = null;
        await conn.save();
      } catch (error: unknown) {
        await this.recordConnectionError(conn, error);
        this.logger.warn(
          `Auto-sync Google Calendar untuk invoice ${payload.invoiceNumber} (user ${conn.userId.toString()}) gagal: ${extractGoogleErrorMessage(error)}`,
        );
      }
    }
  }

  async syncEventInvoiceRemoved(eventInvoiceId: string): Promise<void> {
    if (!Types.ObjectId.isValid(eventInvoiceId)) {
      return;
    }
    const eventInvoiceObjectId = new Types.ObjectId(eventInvoiceId);
    const links = await this.eventLinkModel
      .find({ eventInvoiceId: eventInvoiceObjectId })
      .lean();

    if (links.length === 0) {
      return;
    }

    const connections = await this.connectionModel.find({
      userId: { $in: links.map((l) => l.userId) },
    });
    const connMap = new Map(
      connections.map((conn) => [conn.userId.toString(), conn]),
    );

    for (const link of links) {
      const conn = connMap.get(link.userId.toString());
      if (!conn) continue;
      try {
        const { calendar } = await this.getAuthorizedCalendar(conn);
        await calendar.events.delete({
          calendarId: link.calendarId || conn.calendarId || 'primary',
          eventId: link.googleEventId,
        });
      } catch (error: unknown) {
        const status = extractGoogleErrorStatus(error);
        if (status !== 404 && status !== 410) {
          this.logger.warn(
            `Gagal menghapus event Google Calendar ${link.googleEventId}: ${extractGoogleErrorMessage(error)}`,
          );
        }
      }
    }

    await this.eventLinkModel.deleteMany({
      eventInvoiceId: eventInvoiceObjectId,
    });
  }

  async getDashboardCalendarData(
    userId: string | undefined,
    year: number,
    month: number,
  ): Promise<{
    sync: DashboardGoogleCalendarSyncMeta;
    events: DashboardGoogleCalendarEvent[];
  }> {
    const oauth = this.getOAuthConfig();
    if (!userId || !Types.ObjectId.isValid(userId)) {
      return {
        sync: {
          configured: oauth.configured,
          connected: false,
          twoWayEnabled: false,
          autoPushEvents: true,
          googleEmail: null,
          calendarSummary: null,
          lastSyncedAt: null,
          lastError: null,
        },
        events: [],
      };
    }

    const conn = await this.connectionModel.findOne({
      userId: new Types.ObjectId(userId),
    });

    if (!conn) {
      return {
        sync: {
          configured: oauth.configured,
          connected: false,
          twoWayEnabled: false,
          autoPushEvents: true,
          googleEmail: null,
          calendarSummary: null,
          lastSyncedAt: null,
          lastError: null,
        },
        events: [],
      };
    }

    const buildMeta = (): DashboardGoogleCalendarSyncMeta => ({
      configured: oauth.configured,
      connected: true,
      twoWayEnabled: Boolean(conn.twoWayEnabled),
      autoPushEvents: Boolean(conn.autoPushEvents),
      googleEmail: conn.googleEmail,
      calendarSummary: conn.calendarSummary || 'Kalender Utama',
      lastSyncedAt: conn.lastSyncedAt ? conn.lastSyncedAt.toISOString() : null,
      lastError: conn.lastError ?? null,
    });

    if (!conn.twoWayEnabled) {
      return {
        sync: buildMeta(),
        events: [],
      };
    }

    try {
      const { calendar } = await this.getAuthorizedCalendar(conn);
      const mm = String(month).padStart(2, '0');
      const nextMonthDate = new Date(Date.UTC(year, month, 1));
      const nextYear = nextMonthDate.getUTCFullYear();
      const nextMm = String(nextMonthDate.getUTCMonth() + 1).padStart(2, '0');

      const monthStartIso = `${year}-${mm}-01`;
      const monthEndExclusiveIso = `${nextYear}-${nextMm}-01`;

      const [listRes, links] = await Promise.all([
        calendar.events.list({
          calendarId: conn.calendarId || 'primary',
          timeMin: `${monthStartIso}T00:00:00+07:00`,
          timeMax: `${monthEndExclusiveIso}T00:00:00+07:00`,
          singleEvents: true,
          orderBy: 'startTime',
          timeZone: 'Asia/Jakarta',
          maxResults: 250,
        }),
        this.eventLinkModel
          .find({ userId: conn.userId })
          .select({ googleEventId: 1 })
          .lean(),
      ]);

      const pushedIds = new Set(links.map((item) => item.googleEventId));
      const items = listRes.data.items ?? [];
      const events: DashboardGoogleCalendarEvent[] = [];

      for (const item of items) {
        const googleEventId = item.id ?? '';
        if (!googleEventId) continue;
        if (item.status === 'cancelled') continue;
        if (pushedIds.has(googleEventId)) continue;
        if (item.extendedProperties?.private?.mcSource === 'mc-management') {
          continue;
        }

        const expanded = this.mapGoogleEventToMonthDays(
          item,
          monthStartIso,
          monthEndExclusiveIso,
          conn.calendarSummary || 'Google Calendar',
        );
        events.push(...expanded);
      }

      if (conn.lastError) {
        conn.lastError = null;
        await conn.save();
      }

      return {
        sync: buildMeta(),
        events,
      };
    } catch (error: unknown) {
      await this.recordConnectionError(conn, error);
      this.logger.warn(
        `Gagal menarik agenda Google Calendar untuk dashboard (user ${userId}): ${extractGoogleErrorMessage(error)}`,
      );
      return {
        sync: buildMeta(),
        events: [],
      };
    }
  }

  private mapGoogleEventToMonthDays(
    item: calendar_v3.Schema$Event,
    monthStartIso: string,
    monthEndExclusiveIso: string,
    calendarSummary: string,
  ): DashboardGoogleCalendarEvent[] {
    const googleEventId = item.id ?? '';
    const title = item.summary?.trim() || '(Tanpa Judul)';
    const description = item.description?.trim() || '';
    const location = item.location?.trim() || '';
    const htmlLink = item.htmlLink?.trim() || '';

    if (item.start?.date) {
      const startIso = item.start.date;
      const exclusiveEnd = item.end?.date || shiftIsoDate(startIso, 1);
      const results: DashboardGoogleCalendarEvent[] = [];
      let cursor = startIso < monthStartIso ? monthStartIso : startIso;
      const limit =
        exclusiveEnd > monthEndExclusiveIso
          ? monthEndExclusiveIso
          : exclusiveEnd;

      while (cursor < limit && results.length < 31) {
        results.push({
          id: `gcal:${googleEventId}:${cursor}`,
          googleEventId,
          title,
          description,
          location,
          eventDate: cursor,
          endDate: shiftIsoDate(exclusiveEnd, -1),
          startTime: '',
          endTime: '',
          allDay: true,
          htmlLink,
          calendarSummary,
        });
        cursor = shiftIsoDate(cursor, 1);
      }
      return results;
    }

    if (item.start?.dateTime) {
      const startDt = new Date(item.start.dateTime);
      const endDt = item.end?.dateTime ? new Date(item.end.dateTime) : startDt;
      if (Number.isNaN(startDt.getTime())) {
        return [];
      }
      const eventDate = formatJakartaDate(startDt);
      const endDate = Number.isNaN(endDt.getTime())
        ? eventDate
        : formatJakartaDate(endDt);
      const startTime = formatJakartaTime(startDt);
      const endTime = Number.isNaN(endDt.getTime())
        ? startTime
        : formatJakartaTime(endDt);

      if (eventDate < monthStartIso || eventDate >= monthEndExclusiveIso) {
        return [];
      }

      return [
        {
          id: `gcal:${googleEventId}:${eventDate}`,
          googleEventId,
          title,
          description,
          location,
          eventDate,
          endDate,
          startTime,
          endTime,
          allDay: false,
          htmlLink,
          calendarSummary,
        },
      ];
    }

    return [];
  }

  private async listMcGoogleEventIdsByInvoice(
    calendar: calendar_v3.Calendar,
    calendarId: string,
    minDateIso: string,
  ): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    let pageToken: string | undefined;

    for (let page = 0; page < 10; page += 1) {
      const res = await calendar.events.list({
        calendarId,
        privateExtendedProperty: ['mcSource=mc-management'],
        timeMin: `${minDateIso}T00:00:00+07:00`,
        singleEvents: false,
        maxResults: 250,
        ...(pageToken ? { pageToken } : {}),
      });
      const items = res.data.items ?? [];
      for (const item of items) {
        if (!item.id || item.status === 'cancelled') continue;
        const mcSource = item.extendedProperties?.private?.mcSource;
        const invId = item.extendedProperties?.private?.mcEventInvoiceId;
        if (mcSource !== 'mc-management' || !invId) continue;
        const list = map.get(invId) ?? [];
        if (!list.includes(item.id)) list.push(item.id);
        map.set(invId, list);
      }
      pageToken = res.data.nextPageToken ?? undefined;
      if (!pageToken) break;
    }

    return map;
  }

  private async upsertGoogleEventForConnection(
    conn: GoogleCalendarConnectionDocument,
    calendar: calendar_v3.Calendar,
    payload: EventInvoiceSyncPayload,
    existingLink?: {
      calendarId: string;
      googleEventId: string;
    },
    knownRemoteEventIds?: string[],
  ): Promise<'created' | 'updated'> {
    const calendarId = conn.calendarId || 'primary';
    const requestBody = this.buildGoogleEventRequestBody(payload);
    const eventInvoiceObjectId = new Types.ObjectId(payload.id);

    const candidateIds: string[] = [];
    if (existingLink && existingLink.calendarId === calendarId) {
      candidateIds.push(existingLink.googleEventId);
    }

    if (knownRemoteEventIds) {
      for (const remoteId of knownRemoteEventIds) {
        if (!candidateIds.includes(remoteId)) candidateIds.push(remoteId);
      }
    } else if (candidateIds.length === 0) {
      const found = await calendar.events.list({
        calendarId,
        privateExtendedProperty: [`mcEventInvoiceId=${payload.id}`],
        singleEvents: false,
        maxResults: 10,
      });
      for (const item of found.data.items ?? []) {
        if (!item.id || item.status === 'cancelled') continue;
        const mcSource = item.extendedProperties?.private?.mcSource;
        const invId = item.extendedProperties?.private?.mcEventInvoiceId;
        if (mcSource !== 'mc-management' || invId !== payload.id) continue;
        if (!candidateIds.includes(item.id)) candidateIds.push(item.id);
      }
    }

    let keptGoogleEventId: string | null = null;
    for (const candidateId of candidateIds) {
      try {
        await calendar.events.patch({
          calendarId,
          eventId: candidateId,
          requestBody,
        });
        keptGoogleEventId = candidateId;
        break;
      } catch (error: unknown) {
        const status = extractGoogleErrorStatus(error);
        if (status !== 404 && status !== 410) {
          throw error;
        }
        // Jika event sudah dihapus di sisi Google, buat ulang sebagai event baru.
      }
    }

    if (keptGoogleEventId) {
      await this.eventLinkModel.updateOne(
        { eventInvoiceId: eventInvoiceObjectId, userId: conn.userId },
        {
          $set: {
            eventInvoiceId: eventInvoiceObjectId,
            userId: conn.userId,
            calendarId,
            googleEventId: keptGoogleEventId,
          },
        },
        { upsert: true },
      );

      for (const dupId of candidateIds) {
        if (dupId === keptGoogleEventId) continue;
        try {
          await calendar.events.delete({
            calendarId,
            eventId: dupId,
          });
        } catch (error: unknown) {
          const status = extractGoogleErrorStatus(error);
          if (status !== 404 && status !== 410) {
            this.logger.warn(
              `Gagal menghapus duplikat Google Calendar ${dupId}: ${extractGoogleErrorMessage(error)}`,
            );
          }
        }
      }

      return 'updated';
    }

    const inserted = await calendar.events.insert({
      calendarId,
      requestBody,
    });
    const googleEventId = inserted.data.id;
    if (!googleEventId) {
      throw new Error('Google Calendar tidak mengembalikan event ID.');
    }

    await this.eventLinkModel.updateOne(
      { eventInvoiceId: eventInvoiceObjectId, userId: conn.userId },
      {
        $set: {
          eventInvoiceId: eventInvoiceObjectId,
          userId: conn.userId,
          calendarId,
          googleEventId,
        },
      },
      { upsert: true },
    );

    await this.eventInvoiceModel.updateOne(
      { _id: eventInvoiceObjectId, googleEventId: null },
      { $set: { googleEventId } },
    );

    return 'created';
  }

  private buildGoogleEventRequestBody(
    payload: EventInvoiceSyncPayload,
  ): calendar_v3.Schema$Event {
    const slot = parseEventTimeSlot(payload.eventTime, 120);
    const statusLabel = STATUS_LABEL_ID[payload.status] ?? payload.status;
    const prefix = payload.status === 'DRAFT' ? '[Draft] ' : '';

    const descriptionLines = [
      `No. Invoice: ${payload.invoiceNumber}`,
      `Klien: ${payload.clientName} (${payload.clientPhone})`,
      `Kategori: ${payload.eventCategoryName || '-'}`,
      `Status Pembayaran: ${statusLabel}`,
      `Paket: ${payload.mainPackageName || '-'}`,
      `Jam Acara: ${payload.eventTime || '-'}`,
      '',
      'Disinkronkan otomatis dari MC Management.',
    ];

    const timeRange: Pick<calendar_v3.Schema$Event, 'start' | 'end'> =
      slot.kind === 'INTERVAL'
        ? {
            start: {
              dateTime: formatJakartaOffsetDateTime(
                payload.eventDate,
                slot.startMinutes,
              ),
              timeZone: 'Asia/Jakarta',
            },
            end: {
              dateTime: formatJakartaOffsetDateTime(
                payload.eventDate,
                slot.endMinutes,
              ),
              timeZone: 'Asia/Jakarta',
            },
          }
        : {
            start: { date: payload.eventDate },
            end: { date: shiftIsoDate(payload.eventDate, 1) },
          };

    const remindersConfig: calendar_v3.Schema$Event['reminders'] =
      payload.reminders && payload.reminders.length > 0
        ? {
            useDefault: false,
            overrides: payload.reminders.slice(0, 5).map((r) => ({
              method: r.method,
              minutes: toGoogleCalendarReminderMinutes(r.value, r.unit),
            })),
          }
        : { useDefault: true };

    return {
      summary: `${prefix}${payload.eventName} (${payload.clientName})`,
      location: payload.venue || undefined,
      description: descriptionLines.join('\n'),
      ...timeRange,
      reminders: remindersConfig,
      extendedProperties: {
        private: {
          mcEventInvoiceId: payload.id,
          mcSource: 'mc-management',
        },
      },
    };
  }

  private async requireConnection(
    userId: string,
  ): Promise<GoogleCalendarConnectionDocument> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('Identitas pengguna tidak valid.');
    }
    const conn = await this.connectionModel.findOne({
      userId: new Types.ObjectId(userId),
    });
    if (!conn) {
      throw new BadRequestException(
        'Akun Google Calendar belum terhubung. Silakan hubungkan akun Google Anda terlebih dahulu.',
      );
    }
    return conn;
  }

  private async getAuthorizedCalendar(
    conn: GoogleCalendarConnectionDocument,
  ): Promise<{ client: Auth.OAuth2Client; calendar: calendar_v3.Calendar }> {
    const oauth = this.getOAuthConfig();
    if (!oauth.configured) {
      throw new BadRequestException(
        'Google OAuth belum dikonfigurasi di server.',
      );
    }

    const secret = this.getCryptoSecret();
    let accessToken: string;
    let refreshToken: string | undefined;
    try {
      accessToken = decryptGoogleToken(conn.encryptedAccessToken, secret);
      refreshToken = conn.encryptedRefreshToken
        ? decryptGoogleToken(conn.encryptedRefreshToken, secret)
        : undefined;
    } catch {
      const msg =
        'Sesi Google Calendar tidak dapat dibaca. Silakan putuskan koneksi lalu hubungkan ulang akun Google Anda.';
      conn.lastError = msg;
      try {
        await conn.save();
      } catch {
        // Abaikan jika penyimpanan error gagal
      }
      throw new BadRequestException(msg);
    }

    const client = this.createOAuthClient(oauth.redirectUri);
    client.setCredentials({
      access_token: accessToken,
      refresh_token: refreshToken,
      expiry_date: conn.tokenExpiresAt
        ? conn.tokenExpiresAt.getTime()
        : undefined,
    });

    const isExpiringSoon =
      !conn.tokenExpiresAt ||
      conn.tokenExpiresAt.getTime() <= Date.now() + 60_000;

    if (isExpiringSoon && refreshToken) {
      try {
        const refreshed = await client.getAccessToken();
        const nextToken = refreshed.token || client.credentials.access_token;
        if (nextToken && nextToken !== accessToken) {
          conn.encryptedAccessToken = encryptGoogleToken(nextToken, secret);
          if (typeof client.credentials.expiry_date === 'number') {
            conn.tokenExpiresAt = new Date(client.credentials.expiry_date);
          } else {
            conn.tokenExpiresAt = new Date(Date.now() + 50 * 60 * 1000);
          }
          await conn.save();
        }
      } catch (error: unknown) {
        await this.recordConnectionError(conn, error);
        throw new BadRequestException(
          conn.lastError ||
            'Sesi Google Calendar kedaluwarsa. Silakan hubungkan ulang akun Google Anda.',
        );
      }
    }

    return {
      client,
      calendar: this.createCalendarClient(client),
    };
  }

  private async recordConnectionError(
    conn: GoogleCalendarConnectionDocument,
    error: unknown,
  ): Promise<void> {
    const rawMsg = extractGoogleErrorMessage(error);
    const isRevoked =
      /invalid_grant|invalid_token|token has been expired or revoked/i.test(
        rawMsg,
      );
    conn.lastError = isRevoked
      ? 'Sesi Google Calendar kedaluwarsa atau akses dicabut. Silakan hubungkan ulang akun Google Anda.'
      : rawMsg;
    try {
      await conn.save();
    } catch {
      // Abaikan jika penyimpanan error gagal
    }
  }
}
