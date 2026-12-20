import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  AnyMessageContent,
  AuthenticationCreds,
  AuthenticationState,
  ConnectionState,
  SignalDataSet,
  SignalDataTypeMap,
  SocketConfig,
  WAPresence,
  WASocket,
} from '@whiskeysockets/baileys';
import { Model } from 'mongoose';
import QRCode from 'qrcode';
import { normalizeWhatsappPhone } from '../events-invoices/events-invoices.service';
import {
  WhatsappAuth,
  WhatsappAuthDocument,
} from './entities/whatsapp-auth.entity';

export type BaileysModule = typeof import('@whiskeysockets/baileys');

export type WhatsappConnectionStatus =
  'disconnected' | 'connecting' | 'qr' | 'connected';

export interface WhatsappConnectedUser {
  id: string;
  name: string;
  phone: string;
}

export interface WhatsappStatusResponse {
  status: WhatsappConnectionStatus;
  qrCode: string | null;
  qrDataUrl: string | null;
  connectedUser: WhatsappConnectedUser | null;
  lastError: string | null;
  updatedAt: string;
}

export interface WhatsappSendResult {
  success: true;
  messageId: string | null;
  jid: string;
  filename?: string;
}

type BaileysLogger = SocketConfig['logger'];

const CREDS_KEY = 'creds';
const VERSION_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const TRANSIENT_SEND_ERROR_RE =
  /connection closed|not open|timed out|timeout|stream errored|bad mac|no session|prekey|econnreset|etimedout|socket hang up|conflict/i;
const TRANSIENT_STATUS_CODES = new Set([408, 428, 500, 503, 515]);
const IGNORED_JID_SUFFIXES = ['@g.us', '@broadcast', '@newsletter'];
const SIGNAL_DECRYPT_NOISE_RE =
  /no matching sessions found|bad mac|no session record|no sessions available/i;
const LIBSIGNAL_DECRYPT_ERROR_RE =
  /^(?:Failed to decrypt message with any known session|Session error:.*(?:Bad MAC|No matching sessions|No session record|No sessions available))/i;

function extractPhoneFromJid(jid?: string | null): string {
  if (!jid) return '';
  const beforeAt = jid.split('@')[0] ?? '';
  const beforeDevice = beforeAt.split(':')[0] ?? '';
  return beforeDevice.replace(/\D/g, '');
}

@Injectable()
export class WhatsappService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WhatsappService.name);
  protected versionLookupTimeoutMs = 1500;
  protected connectWaitTimeoutMs = 5000;
  protected postOpenSettleMs = 350;
  protected sendRetryDelayMs = 750;
  protected typingBaseDelayMs = 1000;
  protected typingMaxDelayMs = 2400;

  private socket: WASocket | null = null;
  private status: WhatsappConnectionStatus = 'disconnected';
  private qrCode: string | null = null;
  private qrDataUrl: string | null = null;
  private connectedUser: WhatsappConnectedUser | null = null;
  private lastError: string | null = null;
  private updatedAt = new Date().toISOString();
  private openedAt = 0;
  private manualDisconnect = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private connectPromise: Promise<WhatsappStatusResponse> | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private readyWaiters: Array<() => void> = [];
  private cachedVersion: [number, number, number] | null = null;
  private cachedVersionAt = 0;
  private originalConsoleError: typeof console.error | null = null;

  constructor(
    @InjectModel(WhatsappAuth.name)
    private readonly whatsappAuthModel: Model<WhatsappAuthDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test') {
      return;
    }
    try {
      const hasSession = await this.whatsappAuthModel.exists({
        key: CREDS_KEY,
      });
      if (hasSession) {
        this.logger.log(
          'Sesi WhatsApp ditemukan di MongoDB. Menyambungkan ulang otomatis...',
        );
        await this.connect();
      }
    } catch (error: unknown) {
      this.logger.warn(
        `Gagal menyambungkan sesi WhatsApp otomatis: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.manualDisconnect = true;
    this.clearReconnectTimer();
    this.resolveReadyWaiters();
    this.restoreConsoleError();
    const activeSocket = this.socket;
    this.socket = null;
    if (activeSocket) {
      try {
        await activeSocket.end(undefined);
      } catch {
        // Abaikan error saat shutdown
      }
    }
  }

  getStatus(): WhatsappStatusResponse {
    return {
      status: this.status,
      qrCode: this.qrCode,
      qrDataUrl: this.qrDataUrl,
      connectedUser: this.connectedUser,
      lastError: this.lastError,
      updatedAt: this.updatedAt,
    };
  }

  async connect(): Promise<WhatsappStatusResponse> {
    if (
      this.status === 'connected' &&
      this.socket &&
      !this.isSocketWsClosed()
    ) {
      return this.getStatus();
    }
    if (this.status === 'qr' && this.qrDataUrl && this.socket) {
      return this.getStatus();
    }
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = this.startSocket().finally(() => {
      this.connectPromise = null;
    });
    return this.connectPromise;
  }

  async requestPairingCode(
    rawPhoneNumber: string,
  ): Promise<{ pairingCode: string; phoneNumber: string }> {
    const normalizedPhone = normalizeWhatsappPhone(rawPhoneNumber);
    if (normalizedPhone.length < 8) {
      throw new BadRequestException('Nomor WhatsApp minimal 8 digit.');
    }
    if (this.status === 'connected' && this.socket) {
      throw new BadRequestException(
        'WhatsApp sudah terhubung. Putuskan koneksi terlebih dahulu jika ingin menautkan nomor lain.',
      );
    }

    if (!this.socket || this.status === 'disconnected') {
      await this.connect();
    }

    if (this.status === 'connecting') {
      await this.waitForSocketTransition(
        Math.min(this.connectWaitTimeoutMs || 1000, 3000),
      );
    } else if (this.status !== 'qr') {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    if (!this.socket) {
      throw new BadRequestException(
        'Sesi WhatsApp belum siap. Silakan coba lagi beberapa detik.',
      );
    }

    try {
      const code = await this.socket.requestPairingCode(normalizedPhone);
      this.touchUpdatedAt();
      return {
        pairingCode: code,
        phoneNumber: normalizedPhone,
      };
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal membuat pairing code WhatsApp.';
      this.lastError = message;
      this.touchUpdatedAt();
      throw new BadRequestException(message);
    }
  }

  async logout(): Promise<WhatsappStatusResponse> {
    this.manualDisconnect = true;
    this.clearReconnectTimer();

    const activeSocket = this.socket;
    this.socket = null;

    if (activeSocket) {
      try {
        await activeSocket.logout();
      } catch {
        // Socket mungkin sudah tertutup; tetap lanjut bersihkan auth state
      }
      try {
        await activeSocket.end(undefined);
      } catch {
        // Abaikan
      }
    }

    await this.clearAuthState();

    this.status = 'disconnected';
    this.qrCode = null;
    this.qrDataUrl = null;
    this.connectedUser = null;
    this.lastError = null;
    this.openedAt = 0;
    this.touchUpdatedAt();
    this.resolveReadyWaiters();

    return this.getStatus();
  }

  async sendText(params: {
    phone: string;
    message: string;
  }): Promise<WhatsappSendResult> {
    const trimmedMessage = params.message.trim();
    if (!trimmedMessage) {
      throw new BadRequestException('Isi pesan tidak boleh kosong.');
    }

    const { messageId, jid } = await this.executeSendMessage(
      params.phone,
      () => ({
        text: trimmedMessage,
      }),
      trimmedMessage.length,
    );

    return {
      success: true,
      messageId,
      jid,
    };
  }

  async sendDocument(params: {
    phone: string;
    buffer: Buffer;
    filename: string;
    mimetype?: string;
    caption?: string;
  }): Promise<WhatsappSendResult> {
    if (!params.buffer || params.buffer.length === 0) {
      throw new BadRequestException('File PDF invoice tidak boleh kosong.');
    }

    const safeFilename = params.filename.trim() || 'Invoice.pdf';
    const caption = params.caption?.trim();

    const { messageId, jid } = await this.executeSendMessage(
      params.phone,
      () => ({
        document: params.buffer,
        mimetype: params.mimetype || 'application/pdf',
        fileName: safeFilename,
        caption: caption || undefined,
      }),
      caption?.length ?? 0,
    );

    return {
      success: true,
      messageId,
      jid,
      filename: safeFilename,
    };
  }

  protected async loadBaileys(): Promise<BaileysModule> {
    return import('@whiskeysockets/baileys');
  }

  protected async generateQrDataUrl(qr: string): Promise<string> {
    return QRCode.toDataURL(qr, {
      width: 320,
      margin: 2,
    });
  }

  private isSocketWsClosed(): boolean {
    if (!this.socket) return true;
    const ws = (
      this.socket as unknown as {
        ws?: { isOpen?: boolean; isClosed?: boolean };
      }
    ).ws;
    if (!ws) return false;
    return ws.isOpen === false || ws.isClosed === true;
  }

  private async settlePostOpen(): Promise<void> {
    if (this.openedAt > 0 && this.postOpenSettleMs > 0) {
      const elapsed = Date.now() - this.openedAt;
      if (elapsed < this.postOpenSettleMs) {
        await new Promise((resolve) =>
          setTimeout(resolve, this.postOpenSettleMs - elapsed),
        );
      }
    }
    await this.writeQueue;
  }

  private getTypingDelayMs(textLength = 0): number {
    if (this.typingMaxDelayMs <= 0) {
      return 0;
    }
    const baseDelay = Math.max(0, this.typingBaseDelayMs);
    const maxDelay = Math.max(baseDelay, this.typingMaxDelayMs);
    const estimatedDelay = Math.max(baseDelay, 900 + textLength * 15);
    return Math.min(maxDelay, estimatedDelay);
  }

  private async safePresenceSubscribe(
    socket: WASocket,
    jid: string,
  ): Promise<void> {
    if (typeof socket.presenceSubscribe !== 'function') return;
    try {
      await socket.presenceSubscribe(jid);
    } catch {
      // Presence subscription bersifat opsional; jangan gagalkan pengiriman pesan
    }
  }

  private async safeSendPresenceUpdate(
    socket: WASocket,
    type: WAPresence,
    jid: string,
  ): Promise<void> {
    if (typeof socket.sendPresenceUpdate !== 'function') return;
    try {
      await socket.sendPresenceUpdate(type, jid);
    } catch {
      // Status mengetik bersifat opsional; jangan gagalkan pengiriman pesan
    }
  }

  private async reconnectForSend(): Promise<void> {
    await this.connect();
    if (this.status === 'connecting') {
      await this.waitForSocketTransition(6000);
    }
  }

  private extractErrorInfo(error: unknown): {
    message: string;
    statusCode?: number;
  } {
    if (error instanceof Error) {
      const boomErr = error as Error & {
        output?: { statusCode?: number };
      };
      return {
        message: error.message || 'Kesalahan tidak diketahui.',
        statusCode: boomErr.output?.statusCode,
      };
    }
    if (error && typeof error === 'object') {
      const record = error as {
        message?: unknown;
        output?: { statusCode?: number };
      };
      return {
        message:
          typeof record.message === 'string'
            ? record.message
            : 'Kesalahan tidak diketahui.',
        statusCode: record.output?.statusCode,
      };
    }
    return {
      message: typeof error === 'string' ? error : 'Kesalahan tidak diketahui.',
    };
  }

  private isTransientError(message: string, statusCode?: number): boolean {
    return (
      TRANSIENT_SEND_ERROR_RE.test(message) ||
      (statusCode !== undefined && TRANSIENT_STATUS_CODES.has(statusCode))
    );
  }

  private async executeSendMessage(
    rawPhone: string,
    buildContent: () => AnyMessageContent,
    textLength = 0,
  ): Promise<{ messageId: string | null; jid: string }> {
    const maxAttempts = 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const { socket, jid } = await this.resolveReadyTarget(rawPhone);
        await this.settlePostOpen();

        const content = buildContent();
        const typingDelayMs = this.getTypingDelayMs(textLength);
        await this.safePresenceSubscribe(socket, jid);
        await this.safeSendPresenceUpdate(socket, 'composing', jid);

        try {
          if (typingDelayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, typingDelayMs));
          }
          const sent = await socket.sendMessage(jid, content);
          return {
            messageId: sent?.key?.id ?? null,
            jid,
          };
        } finally {
          await this.safeSendPresenceUpdate(socket, 'paused', jid);
        }
      } catch (error: unknown) {
        if (error instanceof HttpException) {
          throw error;
        }

        const { message, statusCode } = this.extractErrorInfo(error);
        const transient = this.isTransientError(message, statusCode);

        if (attempt < maxAttempts && transient) {
          this.logger.warn(
            `Kirim pesan WhatsApp gagal sementara (${message}), menunggu kesiapan sesi lalu mencoba ulang...`,
          );

          if (this.status === 'connecting') {
            await this.waitForSocketTransition(6000);
          } else if (this.isSocketWsClosed() && !this.manualDisconnect) {
            await this.reconnectForSend();
          } else {
            await new Promise((resolve) =>
              setTimeout(resolve, this.sendRetryDelayMs),
            );
          }
          continue;
        }

        const stack = error instanceof Error ? error.stack : undefined;
        this.logger.error(`Gagal mengirim pesan WhatsApp: ${message}`, stack);

        if (this.status !== 'connected' || this.isSocketWsClosed()) {
          throw new BadRequestException(
            'Koneksi WhatsApp terputus sementara. Silakan tunggu beberapa detik atau periksa halaman Koneksi WhatsApp.',
          );
        }

        throw new BadRequestException(
          `Gagal mengirim pesan WhatsApp: ${message}`,
        );
      }
    }

    throw new BadRequestException('Gagal mengirim pesan WhatsApp.');
  }

  private async resolveReadyTarget(rawPhone: string): Promise<{
    socket: WASocket;
    jid: string;
  }> {
    if (this.status === 'connecting') {
      await this.waitForSocketTransition(6000);
    }

    if (this.status === 'connected' && this.isSocketWsClosed()) {
      await this.reconnectForSend();
    }

    if (!this.socket || this.status !== 'connected') {
      throw new BadRequestException(
        'WhatsApp belum terhubung. Silakan scan QR Code di halaman Koneksi WhatsApp terlebih dahulu.',
      );
    }

    const normalizedPhone = normalizeWhatsappPhone(rawPhone);
    const fallbackJid = `${normalizedPhone}@s.whatsapp.net`;

    try {
      const lookup = await this.socket.onWhatsApp(normalizedPhone);
      if (Array.isArray(lookup) && lookup.length > 0) {
        const match = lookup[0];
        if (match && match.exists === false) {
          throw new BadRequestException(
            `Nomor ${normalizedPhone} tidak terdaftar di WhatsApp.`,
          );
        }
        if (match?.jid) {
          return { socket: this.socket, jid: match.jid };
        }
      }
    } catch (error: unknown) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      const { message, statusCode } = this.extractErrorInfo(error);
      if (
        this.isTransientError(message, statusCode) &&
        this.isSocketWsClosed()
      ) {
        throw error;
      }
      this.logger.warn(
        `Pemeriksaan onWhatsApp gagal, memakai JID standar: ${message}`,
      );
    }

    return { socket: this.socket, jid: fallbackJid };
  }

  private async resolveWaVersion(
    baileys: BaileysModule,
  ): Promise<[number, number, number] | undefined> {
    const now = Date.now();
    if (
      this.cachedVersion &&
      now - this.cachedVersionAt < VERSION_CACHE_TTL_MS
    ) {
      return this.cachedVersion;
    }

    let timeoutHandle: NodeJS.Timeout | null = null;
    try {
      const signal =
        typeof AbortSignal !== 'undefined' &&
        typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(this.versionLookupTimeoutMs)
          : undefined;

      const lookupPromise = baileys.fetchLatestBaileysVersion(
        signal ? { signal } : undefined,
      );
      const timeoutPromise = new Promise<null>((resolve) => {
        timeoutHandle = setTimeout(
          () => resolve(null),
          this.versionLookupTimeoutMs,
        );
      });

      const versionInfo = await Promise.race([lookupPromise, timeoutPromise]);
      if (versionInfo?.version) {
        if (versionInfo.isLatest !== false) {
          this.cachedVersion = versionInfo.version;
          this.cachedVersionAt = now;
        }
        return versionInfo.version;
      }
    } catch {
      // Gunakan versi bawaan Baileys jika lookup gagal atau timeout
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }

    return undefined;
  }

  private waitForSocketTransition(timeoutMs: number): Promise<void> {
    if (timeoutMs <= 0 || this.status !== 'connecting') {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.readyWaiters = this.readyWaiters.filter((fn) => fn !== done);
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      this.readyWaiters.push(done);
    });
  }

  private resolveReadyWaiters(): void {
    if (this.readyWaiters.length === 0) return;
    const waiters = [...this.readyWaiters];
    this.readyWaiters = [];
    waiters.forEach((done) => done());
  }

  private async startSocket(): Promise<WhatsappStatusResponse> {
    this.clearReconnectTimer();
    this.manualDisconnect = false;
    this.lastError = null;
    this.status = 'connecting';
    this.qrCode = null;
    this.qrDataUrl = null;
    this.openedAt = 0;
    this.touchUpdatedAt();

    const prevSocket = this.socket;
    this.socket = null;
    if (prevSocket) {
      try {
        await prevSocket.end(undefined);
      } catch {
        // Abaikan error saat menutup socket lama
      }
    }

    try {
      const baileys = await this.loadBaileys();
      const waLogger = this.createBaileysLogger();
      const [authResult, version] = await Promise.all([
        this.createMongoAuthState(baileys),
        this.resolveWaVersion(baileys),
      ]);
      const { state, saveCreds } = authResult;

      const keys = baileys.makeCacheableSignalKeyStore
        ? baileys.makeCacheableSignalKeyStore(state.keys, waLogger)
        : state.keys;

      this.installLibsignalLogFilter();
      const sock = baileys.makeWASocket({
        ...(version ? { version } : {}),
        auth: {
          creds: state.creds,
          keys,
        },
        logger: waLogger,
        browser: baileys.Browsers.ubuntu('MC Management'),
        markOnlineOnConnect: false,
        syncFullHistory: false,
        // Hanya untuk kirim 1-on-1; abaikan grup/status/channel agar tidak memicu dekripsi sia-sia.
        shouldIgnoreJid: (jid: string) =>
          typeof jid === 'string' &&
          IGNORED_JID_SUFFIXES.some((suffix) => jid.endsWith(suffix)),
      });

      this.socket = sock;

      sock.ev.on('creds.update', () => {
        void saveCreds();
      });

      sock.ev.on('connection.update', (update: Partial<ConnectionState>) => {
        void this.handleConnectionUpdate(sock, baileys, update);
      });

      await this.waitForSocketTransition(this.connectWaitTimeoutMs);

      return this.getStatus();
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal menginisialisasi koneksi WhatsApp.';
      this.status = 'disconnected';
      this.lastError = message;
      this.touchUpdatedAt();
      this.resolveReadyWaiters();
      this.logger.error(`Gagal startSocket WhatsApp: ${message}`);
      return this.getStatus();
    }
  }

  private async handleConnectionUpdate(
    sock: WASocket,
    baileys: BaileysModule,
    update: Partial<ConnectionState>,
  ): Promise<void> {
    if (this.socket !== sock) {
      return;
    }

    if (update.qr) {
      try {
        this.qrCode = update.qr;
        this.qrDataUrl = await this.generateQrDataUrl(update.qr);
        this.status = 'qr';
        this.lastError = null;
        this.touchUpdatedAt();
        this.resolveReadyWaiters();
      } catch (error: unknown) {
        this.lastError =
          error instanceof Error ? error.message : 'Gagal membuat gambar QR.';
        this.touchUpdatedAt();
        this.resolveReadyWaiters();
      }
    }

    if (update.connection === 'open') {
      const jid = sock.user?.id ?? '';
      const phone = extractPhoneFromJid(jid);
      this.status = 'connected';
      this.qrCode = null;
      this.qrDataUrl = null;
      this.lastError = null;
      this.openedAt = Date.now();
      this.connectedUser = {
        id: jid,
        name: sock.user?.name || 'WhatsApp Terhubung',
        phone,
      };
      this.touchUpdatedAt();
      this.resolveReadyWaiters();
      this.logger.log(`WhatsApp terhubung (${phone || jid}).`);
      return;
    }

    if (update.connection === 'close') {
      const errObj = update.lastDisconnect?.error as
        { output?: { statusCode?: number }; message?: string } | undefined;
      const statusCode = errObj?.output?.statusCode;
      const loggedOutCode = baileys.DisconnectReason?.loggedOut ?? 401;
      const restartCode = baileys.DisconnectReason?.restartRequired ?? 515;
      const timedOutCode = baileys.DisconnectReason?.timedOut ?? 408;
      const isLoggedOut = statusCode === loggedOutCode || statusCode === 401;
      const hasSessionCreds = Boolean(
        sock.authState?.creds?.me?.id || this.connectedUser,
      );
      const isQrTimeout =
        !hasSessionCreds &&
        (statusCode === timedOutCode ||
          /qr refs attempts ended/i.test(errObj?.message ?? ''));

      if (this.manualDisconnect) {
        this.socket = null;
        this.status = 'disconnected';
        this.qrCode = null;
        this.qrDataUrl = null;
        this.connectedUser = null;
        this.openedAt = 0;
        this.touchUpdatedAt();
        this.resolveReadyWaiters();
        return;
      }

      if (isLoggedOut) {
        this.socket = null;
        await this.clearAuthState();
        this.status = 'disconnected';
        this.qrCode = null;
        this.qrDataUrl = null;
        this.connectedUser = null;
        this.openedAt = 0;
        this.lastError =
          'Sesi WhatsApp terputus atau logout dari perangkat. Silakan scan QR ulang.';
        this.touchUpdatedAt();
        this.resolveReadyWaiters();
        return;
      }

      if (isQrTimeout) {
        this.socket = null;
        this.status = 'disconnected';
        this.qrCode = null;
        this.qrDataUrl = null;
        this.connectedUser = null;
        this.openedAt = 0;
        this.lastError =
          'QR Code kedaluwarsa karena belum dipindai. Klik "Tampilkan QR Code" untuk membuat QR baru.';
        this.touchUpdatedAt();
        this.resolveReadyWaiters();
        return;
      }

      this.status = 'connecting';
      this.connectedUser = null;
      this.openedAt = 0;
      this.lastError = errObj?.message ?? null;
      this.touchUpdatedAt();

      const delayMs = statusCode === restartCode ? 1200 : 3000;
      this.scheduleReconnect(delayMs);
    }
  }

  private scheduleReconnect(delayMs: number): void {
    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualDisconnect) {
        void this.connect();
      }
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private async createMongoAuthState(baileys: BaileysModule): Promise<{
    state: AuthenticationState;
    saveCreds: () => Promise<void>;
  }> {
    await this.writeQueue;

    const readData = async <T>(key: string): Promise<T | null> => {
      const doc = await this.whatsappAuthModel
        .findOne({ key })
        .select({ value: 1 })
        .lean<{ value?: string } | null>();
      if (!doc?.value) return null;
      return JSON.parse(doc.value, baileys.BufferJSON.reviver) as T;
    };

    const enqueue = <T>(fn: () => Promise<T>): Promise<T> => {
      const next = this.writeQueue.then(fn, fn);
      this.writeQueue = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    };

    const writeData = async (key: string, data: unknown): Promise<void> => {
      await enqueue(async () => {
        const serialized = JSON.stringify(data, baileys.BufferJSON.replacer);
        await this.whatsappAuthModel.updateOne(
          { key },
          { $set: { key, value: serialized } },
          { upsert: true },
        );
      });
    };

    const removeData = async (key: string): Promise<void> => {
      await enqueue(async () => {
        await this.whatsappAuthModel.deleteOne({ key });
      });
    };

    const creds: AuthenticationCreds =
      (await readData<AuthenticationCreds>(CREDS_KEY)) ??
      baileys.initAuthCreds();

    return {
      state: {
        creds,
        keys: {
          get: async <T extends keyof SignalDataTypeMap>(
            type: T,
            ids: string[],
          ) => {
            const result: { [id: string]: SignalDataTypeMap[T] } = {};
            await Promise.all(
              ids.map(async (id) => {
                let value = await readData<SignalDataTypeMap[T]>(
                  `${type}-${id}`,
                );
                if (type === 'app-state-sync-key' && value) {
                  value = baileys.proto.Message.AppStateSyncKeyData.fromObject(
                    value as Record<string, unknown>,
                  ) as unknown as SignalDataTypeMap[T];
                }
                if (value !== null) {
                  result[id] = value;
                }
              }),
            );
            return result;
          },
          set: async (data: SignalDataSet) => {
            const entries: Array<{ key: string; value: unknown }> = [];
            (Object.keys(data) as Array<keyof SignalDataTypeMap>).forEach(
              (category) => {
                const categoryEntries = data[category];
                if (!categoryEntries) return;
                Object.entries(categoryEntries).forEach(([id, value]) => {
                  entries.push({ key: `${category}-${id}`, value });
                });
              },
            );

            if (entries.length === 0) return;

            if (typeof this.whatsappAuthModel.bulkWrite === 'function') {
              await enqueue(async () => {
                const ops = entries.map(({ key, value }) =>
                  value !== null && value !== undefined
                    ? {
                        updateOne: {
                          filter: { key },
                          update: {
                            $set: {
                              key,
                              value: JSON.stringify(
                                value,
                                baileys.BufferJSON.replacer,
                              ),
                            },
                          },
                          upsert: true,
                        },
                      }
                    : {
                        deleteOne: {
                          filter: { key },
                        },
                      },
                );
                await this.whatsappAuthModel.bulkWrite(ops, {
                  ordered: false,
                });
              });
              return;
            }

            await Promise.all(
              entries.map(({ key, value }) =>
                value !== null && value !== undefined
                  ? writeData(key, value)
                  : removeData(key),
              ),
            );
          },
        },
      },
      saveCreds: async () => {
        await writeData(CREDS_KEY, creds);
      },
    };
  }

  private async clearAuthState(): Promise<void> {
    await this.whatsappAuthModel.deleteMany({});
  }

  private touchUpdatedAt(): void {
    this.updatedAt = new Date().toISOString();
  }

  private extractBaileysErrorDetail(obj: unknown): string {
    if (obj instanceof Error) return obj.message;
    if (typeof obj === 'string') return obj;
    if (!obj || typeof obj !== 'object') return '';

    const record = obj as Record<string, unknown>;
    const nested = record.ackErr ?? record.err ?? record.error;
    if (nested instanceof Error) return nested.message;
    if (nested && typeof nested === 'object') {
      const msg = (nested as Record<string, unknown>).message;
      if (typeof msg === 'string') return msg;
    }
    if (typeof record.message === 'string') return record.message;
    return '';
  }

  private createBaileysLogger(): BaileysLogger {
    const nestLogger = this.logger;
    const makeLogger = (): BaileysLogger => ({
      level: 'warn',
      child: () => makeLogger(),
      trace: () => undefined,
      debug: () => undefined,
      info: () => undefined,
      warn: (_obj: unknown, msg?: string) => {
        if (msg) nestLogger.warn(msg);
      },
      error: (obj: unknown, msg?: string) => {
        const errDetail = this.extractBaileysErrorDetail(obj);
        const text = msg || errDetail;
        if (!text) return;

        if (
          msg &&
          /failed to decrypt message/i.test(msg) &&
          SIGNAL_DECRYPT_NOISE_RE.test(errDetail)
        ) {
          return;
        }

        if (
          msg &&
          /failed to ack (notification|receipt|call)/i.test(msg) &&
          /connection closed|not open|stream errored|closed/i.test(errDetail)
        ) {
          nestLogger.warn(
            `${msg} (${errDetail}) — socket sedang ditutup/disambungkan ulang.`,
          );
          return;
        }

        nestLogger.error(errDetail && msg ? `${msg}: ${errDetail}` : text);
      },
    });
    return makeLogger();
  }

  private installLibsignalLogFilter(): void {
    if (process.env.NODE_ENV === 'test' || this.originalConsoleError) {
      return;
    }
    const original = console.error;
    this.originalConsoleError = original;
    console.error = (...args: unknown[]) => {
      const first = args[0];
      if (typeof first === 'string' && LIBSIGNAL_DECRYPT_ERROR_RE.test(first)) {
        return;
      }
      original.apply(console, args);
    };
  }

  private restoreConsoleError(): void {
    if (!this.originalConsoleError) {
      return;
    }
    console.error = this.originalConsoleError;
    this.originalConsoleError = null;
  }
}
