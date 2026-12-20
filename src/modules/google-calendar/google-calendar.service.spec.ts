import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Auth, calendar_v3 } from 'googleapis';
import { Types } from 'mongoose';
import {
  decryptGoogleToken,
  encryptGoogleToken,
  signGoogleOAuthState,
  verifyGoogleOAuthState,
} from './google-calendar-crypto.util';
import { GoogleCalendarService } from './google-calendar.service';

type InsertEventArg = {
  calendarId: string;
  requestBody: calendar_v3.Schema$Event;
};

type PatchEventArg = {
  calendarId: string;
  eventId: string;
  requestBody: calendar_v3.Schema$Event;
};

type DeleteEventArg = {
  calendarId: string;
  eventId: string;
};

class TestableGoogleCalendarService extends GoogleCalendarService {
  mockOAuthClient!: {
    generateAuthUrl: jest.Mock<string, [{ state: string }]>;
    getToken: jest.Mock<
      Promise<{
        tokens: {
          access_token: string;
          refresh_token?: string;
          expiry_date?: number;
        };
      }>,
      [string]
    >;
    setCredentials: jest.Mock<void, [Record<string, unknown>]>;
    getAccessToken: jest.Mock<Promise<{ token: string }>, []>;
    revokeToken: jest.Mock<Promise<void>, [string]>;
    credentials: { access_token?: string; expiry_date?: number };
  };
  mockCalendarClient!: {
    calendarList: { list: jest.Mock<Promise<unknown>, [unknown?]> };
    events: {
      list: jest.Mock<Promise<unknown>, [unknown?]>;
      insert: jest.Mock<Promise<{ data: { id: string } }>, [InsertEventArg]>;
      patch: jest.Mock<Promise<{ data: { id: string } }>, [PatchEventArg]>;
      delete: jest.Mock<Promise<unknown>, [DeleteEventArg]>;
    };
  };
  mockProfile = {
    email: 'fitri.mc@gmail.com',
    name: 'Fitri MC',
  };

  protected override createOAuthClient(): Auth.OAuth2Client {
    return this.mockOAuthClient as unknown as Auth.OAuth2Client;
  }

  protected override createCalendarClient(): calendar_v3.Calendar {
    return this.mockCalendarClient as unknown as calendar_v3.Calendar;
  }

  protected override fetchGoogleUserProfile(): Promise<{
    email: string;
    name: string;
  }> {
    return Promise.resolve(this.mockProfile);
  }
}

describe('GoogleCalendarService', () => {
  const secret = 'test-google-secret-32-chars-minimum!!';

  const setup = (envOverrides: Record<string, string> = {}) => {
    const env: Record<string, string> = {
      GOOGLE_CLIENT_ID: 'client-id-123',
      GOOGLE_CLIENT_SECRET: 'client-secret-456',
      GOOGLE_REDIRECT_URI:
        'http://localhost:3001/api/v1/google-calendar/callback',
      GOOGLE_FRONTEND_URL: 'http://localhost:3000',
      JWT_ACCESS_SECRET: secret,
      ...envOverrides,
    };

    const configService = {
      get: jest.fn((key: string) => env[key]),
    } as unknown as ConfigService;

    const userId = new Types.ObjectId().toString();
    const userObjectId = new Types.ObjectId(userId);
    const invId = new Types.ObjectId().toString();
    const catId = new Types.ObjectId();

    let storedConn: {
      _id: Types.ObjectId;
      userId: Types.ObjectId;
      googleEmail: string;
      googleName: string;
      calendarId: string;
      calendarSummary: string;
      twoWayEnabled: boolean;
      autoPushEvents: boolean;
      encryptedAccessToken: string;
      encryptedRefreshToken: string | null;
      tokenExpiresAt: Date | null;
      lastSyncedAt: Date | null;
      lastError: string | null;
      save: jest.Mock;
    } | null = null;

    const links: Array<{
      eventInvoiceId: Types.ObjectId;
      userId: Types.ObjectId;
      calendarId: string;
      googleEventId: string;
    }> = [];

    const makeConnDoc = (
      data: Omit<NonNullable<typeof storedConn>, 'save'>,
    ) => {
      const doc = {
        ...data,
        save: jest.fn().mockImplementation(() => {
          storedConn = doc;
          return Promise.resolve(doc);
        }),
      };
      return doc;
    };

    const connectionModel = {
      findOne: jest.fn(({ userId: uid }: { userId: Types.ObjectId }) => {
        const matched =
          storedConn && storedConn.userId.toString() === uid.toString()
            ? storedConn
            : null;
        return Object.assign(Promise.resolve(matched), {
          lean: () => Promise.resolve(matched),
        });
      }),
      find: jest.fn(() => Promise.resolve(storedConn ? [storedConn] : [])),
      updateOne: jest.fn(
        (
          { userId: uid }: { userId: Types.ObjectId },
          {
            $set,
          }: { $set: Omit<NonNullable<typeof storedConn>, '_id' | 'save'> },
        ) => {
          storedConn = makeConnDoc({
            _id: storedConn?._id ?? new Types.ObjectId(),
            ...$set,
            userId: uid,
          });
          return Promise.resolve({ acknowledged: true });
        },
      ),
      deleteOne: jest.fn(() => {
        storedConn = null;
        return Promise.resolve({ deletedCount: 1 });
      }),
    };

    const eventLinkModel = {
      find: jest.fn(
        (filter?: {
          eventInvoiceId?: Types.ObjectId;
          userId?: Types.ObjectId;
        }) => {
          const filtered = links.filter((l) => {
            if (
              filter?.eventInvoiceId &&
              l.eventInvoiceId.toString() !== filter.eventInvoiceId.toString()
            ) {
              return false;
            }
            if (
              filter?.userId &&
              l.userId.toString() !== filter.userId.toString()
            ) {
              return false;
            }
            return true;
          });
          return {
            select: () => ({ lean: () => Promise.resolve(filtered) }),
            lean: () => Promise.resolve(filtered),
          };
        },
      ),
      updateOne: jest.fn(
        (
          filter: { eventInvoiceId: Types.ObjectId; userId: Types.ObjectId },
          {
            $set,
          }: {
            $set: {
              eventInvoiceId: Types.ObjectId;
              userId: Types.ObjectId;
              calendarId: string;
              googleEventId: string;
            };
          },
        ) => {
          const idx = links.findIndex(
            (l) =>
              l.eventInvoiceId.toString() ===
                filter.eventInvoiceId.toString() &&
              l.userId.toString() === filter.userId.toString(),
          );
          if (idx >= 0) {
            links[idx] = $set;
          } else {
            links.push($set);
          }
          return Promise.resolve({ acknowledged: true });
        },
      ),
      deleteMany: jest.fn(
        (filter?: {
          eventInvoiceId?: Types.ObjectId;
          userId?: Types.ObjectId;
        }) => {
          for (let i = links.length - 1; i >= 0; i--) {
            const l = links[i];
            const matchInv =
              !filter?.eventInvoiceId ||
              l.eventInvoiceId.toString() === filter.eventInvoiceId.toString();
            const matchUser =
              !filter?.userId ||
              l.userId.toString() === filter.userId.toString();
            if (matchInv && matchUser) {
              links.splice(i, 1);
            }
          }
          return Promise.resolve({ deletedCount: 1 });
        },
      ),
    };

    const invoices = [
      {
        _id: new Types.ObjectId(invId),
        invoiceNumber: 'INV/2026/001',
        clientName: 'Nanda & Raka',
        clientPhone: '628123456789',
        eventCategoryId: catId,
        eventName: 'Resepsi Wedding',
        eventDate: '2026-12-15',
        eventTime: '09:00 - 14:00 WIB',
        venue: 'Hotel Mulia Jakarta',
        status: 'DP',
        mainPackageName: 'MC Full Day',
      },
    ];

    const eventInvoiceModel = {
      find: jest.fn(() => ({
        sort: () => ({
          limit: () => ({
            lean: () => Promise.resolve(invoices),
          }),
        }),
      })),
      updateOne: jest.fn(() => Promise.resolve({ acknowledged: true })),
    };

    const eventCategoryModel = {
      find: jest.fn(() => ({
        lean: () => Promise.resolve([{ _id: catId, name: 'Wedding' }]),
      })),
    };

    const service = new TestableGoogleCalendarService(
      configService,
      connectionModel as never,
      eventLinkModel as never,
      eventInvoiceModel as never,
      eventCategoryModel as never,
    );

    service.mockOAuthClient = {
      generateAuthUrl: jest.fn(
        ({ state }: { state: string }) =>
          `https://accounts.google.com/o/oauth2/v2/auth?state=${encodeURIComponent(state)}`,
      ),
      getToken: jest.fn(() =>
        Promise.resolve({
          tokens: {
            access_token: 'ya29.access-token',
            refresh_token: '1//refresh-token',
            expiry_date: Date.now() + 3_600_000,
          },
        }),
      ),
      setCredentials: jest.fn<void, [Record<string, unknown>]>(),
      getAccessToken: jest.fn(() =>
        Promise.resolve({ token: 'ya29.access-token' }),
      ),
      revokeToken: jest.fn(() => Promise.resolve()),
      credentials: { access_token: 'ya29.access-token' },
    };

    service.mockCalendarClient = {
      calendarList: {
        list: jest.fn(() =>
          Promise.resolve({
            data: {
              items: [
                {
                  id: 'fitri.mc@gmail.com',
                  summary: 'Fitri MC',
                  primary: true,
                },
                {
                  id: 'work-cal-id',
                  summary: 'Jadwal MC Studio',
                  primary: false,
                },
              ],
            },
          }),
        ),
      },
      events: {
        list: jest.fn(() =>
          Promise.resolve({
            data: {
              items: [
                {
                  id: 'gcal-pushed-1',
                  summary: 'Resepsi Wedding (Nanda & Raka)',
                  start: { dateTime: '2026-12-15T09:00:00+07:00' },
                  end: { dateTime: '2026-12-15T14:00:00+07:00' },
                  extendedProperties: {
                    private: { mcSource: 'mc-management' },
                  },
                },
                {
                  id: 'gcal-personal-1',
                  summary: 'Meeting Keluarga',
                  location: 'Cafe Kemang',
                  description: 'Bahasan acara pribadi',
                  start: { dateTime: '2026-12-18T15:30:00+07:00' },
                  end: { dateTime: '2026-12-18T17:00:00+07:00' },
                  htmlLink: 'https://calendar.google.com/event?eid=1',
                },
                {
                  id: 'gcal-allday-1',
                  summary: 'Libur Luar Kota',
                  start: { date: '2026-12-20' },
                  end: { date: '2026-12-22' },
                },
              ],
            },
          }),
        ),
        insert: jest.fn(() =>
          Promise.resolve({ data: { id: 'gcal-created-001' } }),
        ),
        patch: jest.fn(() =>
          Promise.resolve({ data: { id: 'gcal-created-001' } }),
        ),
        delete: jest.fn(() => Promise.resolve({})),
      },
    };

    return {
      service,
      userId,
      userObjectId,
      invId,
      links,
      setStoredConn: (next: typeof storedConn) => {
        storedConn = next;
      },
      seedConnected: (
        overrides: Partial<NonNullable<typeof storedConn>> = {},
      ) => {
        storedConn = makeConnDoc({
          _id: new Types.ObjectId(),
          userId: userObjectId,
          googleEmail: 'fitri.mc@gmail.com',
          googleName: 'Fitri MC',
          calendarId: 'primary',
          calendarSummary: 'Kalender Utama',
          twoWayEnabled: true,
          autoPushEvents: true,
          encryptedAccessToken: encryptGoogleToken('ya29.token', secret),
          encryptedRefreshToken: encryptGoogleToken('1//refresh', secret),
          tokenExpiresAt: new Date(Date.now() + 3_600_000),
          lastSyncedAt: null,
          lastError: null,
          ...overrides,
        });
        return storedConn;
      },
    };
  };

  it('encrypts/decrypts Google tokens and signs/verifies OAuth state securely', () => {
    const cipher = encryptGoogleToken('secret-refresh-token', secret);
    expect(cipher).not.toContain('secret-refresh-token');
    expect(decryptGoogleToken(cipher, secret)).toBe('secret-refresh-token');

    const state = signGoogleOAuthState(
      {
        userId: 'u123',
        frontendOrigin: 'http://localhost:3000',
        popup: true,
        nonce: 'abc',
        exp: Date.now() + 60_000,
      },
      secret,
    );
    expect(verifyGoogleOAuthState(state, secret)).toMatchObject({
      userId: 'u123',
      frontendOrigin: 'http://localhost:3000',
      popup: true,
    });
    expect(verifyGoogleOAuthState(`${state}tamper`, secret)).toBeNull();
  });

  it('throws BadRequestException from createAuthUrl when Google OAuth env vars are missing', () => {
    const { service, userId } = setup({
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
    });

    expect(() => service.createAuthUrl(userId)).toThrow(BadRequestException);
  });

  it('generates signed OAuth URL and saves encrypted tokens on callback', async () => {
    const { service, userId } = setup();

    const { url } = service.createAuthUrl(userId, {
      frontendOrigin: 'http://localhost:3000',
      popup: true,
    });
    const parsedUrl = new URL(url);
    const state = parsedUrl.searchParams.get('state') || '';

    const { redirectUrl } = await service.handleOAuthCallback({
      code: 'oauth-auth-code',
      state,
    });

    expect(redirectUrl).toBe(
      'http://localhost:3000/dashboard?gcal=connected&popup=1',
    );

    const status = await service.getStatus(userId);
    expect(status).toMatchObject({
      configured: true,
      connected: true,
      googleEmail: 'fitri.mc@gmail.com',
      twoWayEnabled: true,
      autoPushEvents: true,
      calendarId: 'primary',
    });
  });

  it('dynamically toggles between 2-way and 1-way sync modes and pulls Google events only when twoWayEnabled=true', async () => {
    const { service, userId, seedConnected } = setup();
    seedConnected({ twoWayEnabled: true });

    const twoWayData = await service.getDashboardCalendarData(userId, 2026, 12);
    expect(twoWayData.sync.twoWayEnabled).toBe(true);
    // mc-management pushed event (gcal-pushed-1) must be deduplicated, personal + 2-day all-day retained!
    expect(twoWayData.events).toHaveLength(3);
    expect(twoWayData.events[0]).toMatchObject({
      googleEventId: 'gcal-personal-1',
      title: 'Meeting Keluarga',
      eventDate: '2026-12-18',
      startTime: '15:30',
      endTime: '17:00',
      allDay: false,
    });
    expect(twoWayData.events[1]).toMatchObject({
      googleEventId: 'gcal-allday-1',
      title: 'Libur Luar Kota',
      eventDate: '2026-12-20',
      allDay: true,
    });
    expect(twoWayData.events[2].eventDate).toBe('2026-12-21');

    // Switch dynamically to 1-way sync
    const updatedStatus = await service.updateSettings(userId, {
      twoWayEnabled: false,
    });
    expect(updatedStatus.twoWayEnabled).toBe(false);

    service.mockCalendarClient.events.list.mockClear();
    const oneWayData = await service.getDashboardCalendarData(userId, 2026, 12);
    expect(oneWayData.sync.twoWayEnabled).toBe(false);
    expect(oneWayData.events).toEqual([]);
    expect(service.mockCalendarClient.events.list).not.toHaveBeenCalled();
  });

  it('switches target Google calendar and validates writable calendar list', async () => {
    const { service, userId, seedConnected } = setup();
    seedConnected();

    const calendars = await service.listUserCalendars(userId);
    expect(calendars).toHaveLength(2);

    const updated = await service.updateSettings(userId, {
      calendarId: 'work-cal-id',
    });
    expect(updated.calendarId).toBe('work-cal-id');
    expect(updated.calendarSummary).toBe('Jadwal MC Studio');
  });

  it('pushes, updates, and deletes Google Calendar events on EventInvoice lifecycle changes', async () => {
    const { service, userId, invId, seedConnected, links } = setup();
    seedConnected();

    await service.syncEventInvoiceMutation(
      {
        id: invId,
        invoiceNumber: 'INV/2026/001',
        clientName: 'Nanda & Raka',
        clientPhone: '628123456789',
        eventName: 'Resepsi Wedding',
        eventDate: '2026-12-15',
        eventTime: '09:00 - 14:00 WIB',
        venue: 'Hotel Mulia Jakarta',
        status: 'DP',
        mainPackageName: 'MC Full Day',
        eventCategoryName: 'Wedding',
      },
      userId,
    );

    const insertCall =
      service.mockCalendarClient.events.insert.mock.calls[0]?.[0];
    expect(insertCall?.calendarId).toBe('primary');
    expect(insertCall?.requestBody).toMatchObject({
      summary: 'Resepsi Wedding (Nanda & Raka)',
      location: 'Hotel Mulia Jakarta',
      start: {
        dateTime: '2026-12-15T09:00:00+07:00',
        timeZone: 'Asia/Jakarta',
      },
      end: {
        dateTime: '2026-12-15T14:00:00+07:00',
        timeZone: 'Asia/Jakarta',
      },
    });
    expect(links).toHaveLength(1);

    // Next update patches the same Google Event ID
    await service.syncEventInvoiceMutation(
      {
        id: invId,
        invoiceNumber: 'INV/2026/001',
        clientName: 'Nanda & Raka',
        clientPhone: '628123456789',
        eventName: 'Resepsi Wedding Updated',
        eventDate: '2026-12-15',
        eventTime: '10:00 - 15:00 WIB',
        venue: 'Ritz-Carlton',
        status: 'PAID',
        mainPackageName: 'MC Full Day',
      },
      userId,
    );

    const patchCall =
      service.mockCalendarClient.events.patch.mock.calls[0]?.[0];
    expect(patchCall?.calendarId).toBe('primary');
    expect(patchCall?.eventId).toBe('gcal-created-001');

    // Cancelling deletes from Google Calendar and clears link
    await service.syncEventInvoiceMutation(
      {
        id: invId,
        invoiceNumber: 'INV/2026/001',
        clientName: 'Nanda & Raka',
        clientPhone: '628123456789',
        eventName: 'Resepsi Wedding Updated',
        eventDate: '2026-12-15',
        eventTime: '10:00 - 15:00 WIB',
        venue: 'Ritz-Carlton',
        status: 'CANCELLED',
        mainPackageName: 'MC Full Day',
      },
      userId,
    );

    expect(service.mockCalendarClient.events.delete).toHaveBeenCalledWith({
      calendarId: 'primary',
      eventId: 'gcal-created-001',
    });
    expect(links).toHaveLength(0);
  });

  it('disconnects Google Calendar and revokes OAuth token', async () => {
    const { service, userId, seedConnected } = setup();
    seedConnected();

    const status = await service.disconnect(userId);
    expect(service.mockOAuthClient.revokeToken).toHaveBeenCalledWith(
      '1//refresh',
    );
    expect(status.connected).toBe(false);
    expect(status.googleEmail).toBeNull();
  });

  it('converts invalid_grant on token refresh into BadRequestException and records lastError', async () => {
    const { service, userId, seedConnected } = setup();
    seedConnected({ tokenExpiresAt: null });

    service.mockOAuthClient.getAccessToken.mockRejectedValueOnce(
      Object.assign(new Error('invalid_grant'), {
        response: {
          data: {
            error: 'invalid_grant',
            error_description: 'Token has been expired or revoked.',
          },
        },
      }),
    );

    await expect(service.syncAllEventsForUser(userId)).rejects.toThrow(
      BadRequestException,
    );

    const status = await service.getStatus(userId);
    expect(status.lastError).toContain('hubungkan ulang');
    expect(status.lastError).not.toContain('1//refresh');
  });

  it('resets Google Calendar reminders to useDefault when reminders array is empty', async () => {
    const { service, userId, invId, seedConnected } = setup();
    seedConnected();

    await service.syncEventInvoiceMutation(
      {
        id: invId,
        invoiceNumber: 'INV/2026/002',
        clientName: 'Siti & Budi',
        clientPhone: '628123456789',
        eventName: 'Akad Nikah',
        eventDate: '2026-12-25',
        eventTime: '08:00 - 10:00 WIB',
        venue: 'Masjid Agung',
        status: 'DP',
        mainPackageName: 'MC Akad',
        reminders: [],
      },
      userId,
    );

    const insertCall =
      service.mockCalendarClient.events.insert.mock.calls[0]?.[0];
    expect(insertCall?.requestBody.reminders).toEqual({ useDefault: true });
  });

  it('reuses existing MC event and deletes duplicate copies on syncAllEventsForUser when links were cleared', async () => {
    const { service, userId, invId, seedConnected, links } = setup();
    seedConnected();

    service.mockCalendarClient.events.list.mockResolvedValueOnce({
      data: {
        items: [
          {
            id: 'gcal-dup-keep',
            status: 'confirmed',
            extendedProperties: {
              private: {
                mcSource: 'mc-management',
                mcEventInvoiceId: invId,
              },
            },
          },
          {
            id: 'gcal-dup-remove',
            status: 'confirmed',
            extendedProperties: {
              private: {
                mcSource: 'mc-management',
                mcEventInvoiceId: invId,
              },
            },
          },
        ],
      },
    });

    const result = await service.syncAllEventsForUser(userId);

    expect(result.pushedCount).toBe(0);
    expect(result.updatedCount).toBe(1);
    expect(service.mockCalendarClient.events.insert).not.toHaveBeenCalled();
    expect(service.mockCalendarClient.events.patch).toHaveBeenCalledWith(
      expect.objectContaining({
        calendarId: 'primary',
        eventId: 'gcal-dup-keep',
      }),
    );
    expect(service.mockCalendarClient.events.delete).toHaveBeenCalledWith({
      calendarId: 'primary',
      eventId: 'gcal-dup-remove',
    });
    expect(links).toHaveLength(1);
    expect(links[0]?.googleEventId).toBe('gcal-dup-keep');
  });
});
