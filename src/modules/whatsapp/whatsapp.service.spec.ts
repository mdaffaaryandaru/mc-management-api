import { BadRequestException, Logger } from '@nestjs/common';
import { type BaileysModule, WhatsappService } from './whatsapp.service';

class TestableWhatsappService extends WhatsappService {
  mockBaileys!: BaileysModule;
  mockQrUrl = 'data:image/png;base64,MOCK_QR';

  constructor(
    authModel: never,
    options?: {
      connectWaitTimeoutMs?: number;
      versionLookupTimeoutMs?: number;
      postOpenSettleMs?: number;
      sendRetryDelayMs?: number;
      typingBaseDelayMs?: number;
      typingMaxDelayMs?: number;
    },
  ) {
    super(authModel);
    this.connectWaitTimeoutMs = options?.connectWaitTimeoutMs ?? 0;
    this.versionLookupTimeoutMs = options?.versionLookupTimeoutMs ?? 50;
    this.postOpenSettleMs = options?.postOpenSettleMs ?? 0;
    this.sendRetryDelayMs = options?.sendRetryDelayMs ?? 10;
    this.typingBaseDelayMs = options?.typingBaseDelayMs ?? 0;
    this.typingMaxDelayMs = options?.typingMaxDelayMs ?? 0;
  }

  protected override loadBaileys(): Promise<BaileysModule> {
    return Promise.resolve(this.mockBaileys);
  }

  protected override generateQrDataUrl(): Promise<string> {
    return Promise.resolve(this.mockQrUrl);
  }
}

describe('WhatsappService', () => {
  const setup = (options?: {
    connectWaitTimeoutMs?: number;
    versionLookupTimeoutMs?: number;
    postOpenSettleMs?: number;
    sendRetryDelayMs?: number;
    typingBaseDelayMs?: number;
    typingMaxDelayMs?: number;
  }) => {
    const authStore = new Map<string, string>();
    const authModel = {
      exists: jest.fn(({ key }: { key: string }) =>
        Promise.resolve(authStore.has(key) ? { _id: key } : null),
      ),
      findOne: jest.fn(({ key }: { key: string }) => ({
        select: () => ({
          lean: () =>
            Promise.resolve(
              authStore.has(key) ? { value: authStore.get(key) } : null,
            ),
        }),
      })),
      updateOne: jest.fn(
        ({ key }: { key: string }, { $set }: { $set: { value: string } }) => {
          authStore.set(key, $set.value);
          return Promise.resolve({ acknowledged: true });
        },
      ),
      deleteOne: jest.fn(({ key }: { key: string }) => {
        authStore.delete(key);
        return Promise.resolve({ deletedCount: 1 });
      }),
      deleteMany: jest.fn(() => {
        authStore.clear();
        return Promise.resolve({ deletedCount: 1 });
      }),
    };

    const handlers = new Map<string, Array<(payload: unknown) => void>>();
    const mockSocket = {
      user: {
        id: '628111222333:14@s.whatsapp.net',
        name: 'MC Management WA',
      },
      authState: {
        creds: {} as { me?: { id?: string } },
      },
      ev: {
        on: jest.fn((event: string, fn: (payload: unknown) => void) => {
          const list = handlers.get(event) ?? [];
          list.push(fn);
          handlers.set(event, list);
        }),
      },
      onWhatsApp: jest.fn((phone: string) =>
        Promise.resolve([{ jid: `${phone}@s.whatsapp.net`, exists: true }]),
      ),
      presenceSubscribe: jest.fn(() => Promise.resolve(undefined)),
      sendPresenceUpdate: jest.fn(() => Promise.resolve(undefined)),
      sendMessage: jest.fn(() =>
        Promise.resolve({ key: { id: 'MSG-WA-001' } }),
      ),
      requestPairingCode: jest.fn(() => Promise.resolve('ABCD-EFGH')),
      logout: jest.fn(() => Promise.resolve(undefined)),
      end: jest.fn(() => Promise.resolve(undefined)),
    };

    const mockBaileys = {
      makeWASocket: jest.fn(() => mockSocket),
      fetchLatestBaileysVersion: jest.fn(() =>
        Promise.resolve({
          version: [2, 3000, 1027934701] as [number, number, number],
          isLatest: true,
        }),
      ),
      makeCacheableSignalKeyStore: jest.fn((keys: unknown) => keys),
      initAuthCreds: jest.fn(() => ({ noiseKey: {}, signedIdentityKey: {} })),
      BufferJSON: {
        replacer: (_k: string, v: unknown) => v,
        reviver: (_k: string, v: unknown) => v,
      },
      Browsers: {
        ubuntu: jest.fn((name: string) => ['Ubuntu', name, '1.0.0']),
      },
      DisconnectReason: {
        loggedOut: 401,
        restartRequired: 515,
        timedOut: 408,
      },
      proto: {
        Message: {
          AppStateSyncKeyData: {
            fromObject: (v: unknown) => v,
          },
        },
      },
    } as unknown as BaileysModule;

    const service = new TestableWhatsappService(authModel as never, options);
    service.mockBaileys = mockBaileys;

    const emit = async (event: string, payload: unknown) => {
      const fns = handlers.get(event) ?? [];
      for (const fn of fns) {
        fn(payload);
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    };

    return {
      service,
      authModel,
      authStore,
      mockSocket,
      mockBaileys,
      handlers,
      emit,
    };
  };

  it('starts disconnected and transitions to qr then connected on socket events', async () => {
    const { service, emit } = setup();

    expect(service.getStatus().status).toBe('disconnected');

    await service.connect();
    await emit('connection.update', { qr: 'RAW_QR_STRING' });

    expect(service.getStatus()).toMatchObject({
      status: 'qr',
      qrCode: 'RAW_QR_STRING',
      qrDataUrl: 'data:image/png;base64,MOCK_QR',
    });

    await emit('connection.update', { connection: 'open' });

    expect(service.getStatus()).toMatchObject({
      status: 'connected',
      qrCode: null,
      qrDataUrl: null,
      connectedUser: {
        id: '628111222333:14@s.whatsapp.net',
        name: 'MC Management WA',
        phone: '628111222333',
      },
    });
  });

  it('returns QR directly from connect() when Baileys emits qr shortly after socket init and ignores slow version lookup', async () => {
    const { service, mockBaileys, handlers } = setup({
      connectWaitTimeoutMs: 500,
      versionLookupTimeoutMs: 30,
    });

    (mockBaileys.fetchLatestBaileysVersion as jest.Mock).mockImplementation(
      () => new Promise(() => undefined),
    );
    (mockBaileys.makeWASocket as jest.Mock).mockImplementationOnce(() => {
      const sock = {
        user: undefined,
        authState: { creds: {} },
        ev: {
          on: (event: string, fn: (payload: unknown) => void) => {
            const list = handlers.get(event) ?? [];
            list.push(fn);
            handlers.set(event, list);
          },
        },
        end: jest.fn(() => Promise.resolve(undefined)),
      };
      setTimeout(() => {
        const fns = handlers.get('connection.update') ?? [];
        fns.forEach((fn) => fn({ qr: 'FAST_QR' }));
      }, 15);
      return sock;
    });

    const result = await service.connect();

    expect(result).toMatchObject({
      status: 'qr',
      qrCode: 'FAST_QR',
      qrDataUrl: 'data:image/png;base64,MOCK_QR',
    });
  });

  it('stops at disconnected on unauthenticated 408 QR timeout instead of spinning reconnects', async () => {
    const { service, emit } = setup();

    await service.connect();
    await emit('connection.update', { qr: 'QR_1' });
    await emit('connection.update', {
      connection: 'close',
      lastDisconnect: {
        error: {
          output: { statusCode: 408 },
          message: 'QR refs attempts ended',
        },
      },
    });

    expect(service.getStatus()).toMatchObject({
      status: 'disconnected',
      qrCode: null,
      qrDataUrl: null,
    });
    expect(service.getStatus().lastError).toContain('QR Code kedaluwarsa');
  });

  it('throws BadRequestException when sending document before connected', async () => {
    const { service } = setup();

    await expect(
      service.sendDocument({
        phone: '081234567890',
        buffer: Buffer.from('%PDF-1.4'),
        filename: 'Invoice.pdf',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('normalizes phone, verifies onWhatsApp, and sends PDF document with typing presence when connected', async () => {
    const { service, mockSocket, emit } = setup({
      typingBaseDelayMs: 5,
      typingMaxDelayMs: 15,
    });
    await service.connect();
    await emit('connection.update', { connection: 'open' });

    const pdfBuffer = Buffer.from('%PDF-1.4 invoice-content');
    const result = await service.sendDocument({
      phone: '0812-3456-7890',
      buffer: pdfBuffer,
      filename: 'INV-2026-001.pdf',
      caption: 'Halo Kak, terlampir PDF invoice.',
    });

    const targetJid = '6281234567890@s.whatsapp.net';
    expect(mockSocket.onWhatsApp).toHaveBeenCalledWith('6281234567890');
    expect(mockSocket.presenceSubscribe).toHaveBeenCalledWith(targetJid);
    expect(mockSocket.sendPresenceUpdate).toHaveBeenNthCalledWith(
      1,
      'composing',
      targetJid,
    );
    expect(mockSocket.sendMessage).toHaveBeenCalledWith(targetJid, {
      document: pdfBuffer,
      mimetype: 'application/pdf',
      fileName: 'INV-2026-001.pdf',
      caption: 'Halo Kak, terlampir PDF invoice.',
    });
    expect(mockSocket.sendPresenceUpdate).toHaveBeenNthCalledWith(
      2,
      'paused',
      targetJid,
    );
    expect(
      mockSocket.sendPresenceUpdate.mock.invocationCallOrder[0],
    ).toBeLessThan(mockSocket.sendMessage.mock.invocationCallOrder[0]);
    expect(mockSocket.sendMessage.mock.invocationCallOrder[0]).toBeLessThan(
      mockSocket.sendPresenceUpdate.mock.invocationCallOrder[1],
    );
    expect(result).toEqual({
      success: true,
      messageId: 'MSG-WA-001',
      jid: targetJid,
      filename: 'INV-2026-001.pdf',
    });
  });

  it('simulates typing (composing -> paused) around sendText and clears typing even if send fails', async () => {
    const { service, mockSocket, emit } = setup({
      typingBaseDelayMs: 5,
      typingMaxDelayMs: 15,
    });
    await service.connect();
    await emit('connection.update', { connection: 'open' });

    mockSocket.sendMessage.mockRejectedValueOnce(
      new Error('Unexpected WA reject'),
    );

    await expect(
      service.sendText({ phone: '081234567890', message: 'Halo Kak' }),
    ).rejects.toThrow(BadRequestException);

    const targetJid = '6281234567890@s.whatsapp.net';
    expect(mockSocket.sendPresenceUpdate).toHaveBeenNthCalledWith(
      1,
      'composing',
      targetJid,
    );
    expect(mockSocket.sendPresenceUpdate).toHaveBeenNthCalledWith(
      2,
      'paused',
      targetJid,
    );
  });

  it('still sends message cleanly if presenceSubscribe or sendPresenceUpdate fails', async () => {
    const { service, mockSocket, emit } = setup();
    await service.connect();
    await emit('connection.update', { connection: 'open' });

    mockSocket.presenceSubscribe.mockRejectedValueOnce(
      new Error('presence blocked'),
    );
    mockSocket.sendPresenceUpdate.mockRejectedValue(
      new Error('chatstate failed'),
    );

    const result = await service.sendText({
      phone: '081234567890',
      message: 'Tetap terkirim',
    });

    expect(mockSocket.sendMessage).toHaveBeenCalledTimes(1);
    expect(result.messageId).toBe('MSG-WA-001');
  });

  it('retries once automatically when sendMessage hits a transient Connection Closed error', async () => {
    const { service, mockSocket, emit } = setup();
    await service.connect();
    await emit('connection.update', { connection: 'open' });

    mockSocket.sendMessage
      .mockRejectedValueOnce(new Error('Connection Closed'))
      .mockResolvedValueOnce({ key: { id: 'MSG-RETRY-OK' } });

    const result = await service.sendText({
      phone: '081234567890',
      message: 'Halo tes retry',
    });

    expect(mockSocket.sendMessage).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      success: true,
      messageId: 'MSG-RETRY-OK',
      jid: '6281234567890@s.whatsapp.net',
    });
  });

  it('waits briefly while connecting during reconnect and sends once connection opens', async () => {
    const { service, mockSocket, emit } = setup();
    await service.connect();

    setTimeout(() => {
      void emit('connection.update', { connection: 'open' });
    }, 20);

    const result = await service.sendText({
      phone: '081234567890',
      message: 'Halo saat reconnect',
    });

    expect(mockSocket.sendMessage).toHaveBeenCalledTimes(1);
    expect(result.messageId).toBe('MSG-WA-001');
  });

  it('translates unrecoverable sendMessage errors into BadRequestException instead of 500', async () => {
    const { service, mockSocket, emit } = setup();
    await service.connect();
    await emit('connection.update', { connection: 'open' });

    mockSocket.sendMessage.mockRejectedValue(new Error('Unexpected WA reject'));

    await expect(
      service.sendText({ phone: '081234567890', message: 'Tes gagal' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects unregistered WhatsApp phone numbers', async () => {
    const { service, mockSocket, emit } = setup();
    mockSocket.onWhatsApp.mockResolvedValueOnce([
      { jid: '62899999999@s.whatsapp.net', exists: false },
    ]);

    await service.connect();
    await emit('connection.update', { connection: 'open' });

    await expect(
      service.sendText({ phone: '0899999999', message: 'Tes' }),
    ).rejects.toThrow('tidak terdaftar di WhatsApp');
  });

  it('clears auth state and resets status on logout', async () => {
    const { service, authModel, mockSocket, emit } = setup();
    await service.connect();
    await emit('connection.update', { connection: 'open' });

    const afterLogout = await service.logout();

    expect(mockSocket.logout).toHaveBeenCalled();
    expect(authModel.deleteMany).toHaveBeenCalledWith({});
    expect(afterLogout.status).toBe('disconnected');
    expect(afterLogout.connectedUser).toBeNull();
  });

  it('ignores group/broadcast/newsletter JIDs without blocking 1-on-1 or LID retry receipts', async () => {
    const { service, mockBaileys } = setup();
    await service.connect();

    const makeWASocketMock = mockBaileys.makeWASocket as jest.Mock<
      unknown,
      [{ shouldIgnoreJid: (jid: string) => boolean }]
    >;
    const config = makeWASocketMock.mock.calls[0][0];

    expect(config.shouldIgnoreJid('120363000000000@g.us')).toBe(true);
    expect(config.shouldIgnoreJid('status@broadcast')).toBe(true);
    expect(config.shouldIgnoreJid('120363000000000@newsletter')).toBe(true);
    expect(config.shouldIgnoreJid('6281234567890@s.whatsapp.net')).toBe(false);
    expect(config.shouldIgnoreJid('158888120823914@lid')).toBe(false);
  });

  it('suppresses incoming Signal decrypt spam in Baileys logger and libsignal console.error while preserving real errors', async () => {
    const { service, mockBaileys } = setup();
    const errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const originalEnv = process.env.NODE_ENV;
    const originalConsoleError = console.error;
    const consoleSpy = jest.fn();

    try {
      process.env.NODE_ENV = 'production';
      console.error = consoleSpy;

      await service.connect();

      const makeWASocketMock = mockBaileys.makeWASocket as jest.Mock<
        unknown,
        [{ logger: { error: (obj: unknown, msg?: string) => void } }]
      >;
      const config = makeWASocketMock.mock.calls[0][0];

      config.logger.error(
        { err: new Error('No matching sessions found for message') },
        'failed to decrypt message',
      );
      config.logger.error(
        { err: new Error('Bad MAC') },
        'failed to decrypt message',
      );
      config.logger.error(
        { err: new Error('Unexpected stream failure') },
        'connection error',
      );

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith(
        'connection error: Unexpected stream failure',
      );

      console.error('Failed to decrypt message with any known session...');
      console.error(
        'Session error:Error: Bad MAC Error: Bad MAC',
        'Error: Bad MAC\n    at verifyMAC',
      );
      console.error('Real app error', 'detail');

      expect(consoleSpy).toHaveBeenCalledTimes(1);
      expect(consoleSpy).toHaveBeenCalledWith('Real app error', 'detail');

      await service.onModuleDestroy();
      expect(console.error).toBe(consoleSpy);
    } finally {
      process.env.NODE_ENV = originalEnv;
      console.error = originalConsoleError;
      errorSpy.mockRestore();
    }
  });
});
