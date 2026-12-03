import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import {
  computeFinancials,
  EventsInvoicesService,
  eventsTimesOverlap,
  normalizeWhatsappPhone,
} from './events-invoices.service';

const makeAuthUser = (id: string, name = 'User Test'): AuthUser => ({
  id,
  name,
  email: `${id}@mc.co.id`,
  phone: '081234567890',
  businessName: 'MC Management',
  avatarUrl: null,
  bankName: 'BCA',
  bankAccountNumber: '1234567890',
  bankAccountHolder: 'MC Management',
  roleKey: 'super_admin',
  roleName: 'Super Admin',
  mustChangePassword: false,
  permissions: [
    'events_invoices.read',
    'events_invoices.create',
    'events_invoices.update',
  ],
});

interface SameDateEventMock {
  _id?: Types.ObjectId;
  invoiceNumber: string;
  eventName: string;
  eventDate: string;
  eventTime: string;
  venue?: string;
  status?: string;
}

describe('EventsInvoicesService', () => {
  const setup = (
    options: {
      existingInvoices?: Array<{ invoiceNumber: string }>;
      sameDateEvents?: SameDateEventMock[];
      invoiceExists?: boolean;
      categoryExists?: boolean;
      bankCount?: number;
      findByIdDoc?: unknown;
      findDocs?: unknown[];
      createdByUserId?: Types.ObjectId | null;
      internalNotes?: string;
    } = {},
  ) => {
    const categoryId = new Types.ObjectId();
    const bankId = new Types.ObjectId();
    const paymentId = new Types.ObjectId();
    const docId = new Types.ObjectId();

    const sampleStored = {
      _id: docId,
      invoiceNumber: 'INV/2026/001',
      invoiceDate: '2026-11-26',
      clientName: 'Budi & Ani',
      clientPhone: '6281234567890',
      eventCategoryId: categoryId,
      eventName: 'Wedding Budi & Ani',
      eventDate: '2026-12-12',
      eventTime: '09:00 - 14:00 WIB',
      venue: 'Hotel Mulia Jakarta',
      googleEventId: null,
      mainPackageName: 'MC Wedding Full Day',
      mainPackageDescription: 'Akad & Resepsi',
      baseFee: 3500000,
      additionalItems: [{ name: 'Teapai', price: 500000 }],
      discountType: 'FIXED' as const,
      discountValue: 250000,
      grandTotal: 3750000,
      estimatedMandatoryCosts: { assistFee: 300000, operationalCost: 150000 },
      paymentLogs: [
        {
          _id: paymentId,
          date: '2026-11-26',
          amount: 1500000,
          bankAccountId: bankId,
          note: 'DP Tahap 1',
        },
      ],
      totalPaid: 1500000,
      remainingBalance: 2250000,
      status: 'DP' as const,
      notes: 'Pelunasan H-1 acara.',
      createdByUserId: options.createdByUserId ?? null,
      internalNotes: options.internalNotes ?? '',
      todos: { hMinus1Done: false, hPlus1Done: false },
    };

    const eventInvoiceModel = {
      find: jest.fn().mockImplementation((filter?: Record<string, unknown>) => {
        const isConflictLookup = Boolean(
          filter && Object.prototype.hasOwnProperty.call(filter, 'eventDate'),
        );
        const selectResult = isConflictLookup
          ? (options.sameDateEvents ?? []).filter((item) => {
              if (item.status === 'CANCELLED') return false;
              if (item.eventDate !== filter?.eventDate) return false;
              const neFilter = filter?._id as
                { $ne?: Types.ObjectId } | undefined;
              if (neFilter?.$ne && item._id) {
                return item._id.toString() !== neFilter.$ne.toString();
              }
              return true;
            })
          : (options.existingInvoices ?? []);

        return {
          select: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue(selectResult),
          }),
          sort: jest.fn().mockReturnValue({
            lean: jest
              .fn()
              .mockResolvedValue(options.findDocs ?? [sampleStored]),
          }),
        };
      }),
      exists: jest.fn().mockResolvedValue(options.invoiceExists ?? false),
      create: jest.fn().mockImplementation((payload: Record<string, unknown>) =>
        Promise.resolve({
          toObject: () => ({
            ...sampleStored,
            createdByUserId:
              payload.createdByUserId ?? sampleStored.createdByUserId,
            internalNotes:
              typeof payload.internalNotes === 'string'
                ? payload.internalNotes
                : sampleStored.internalNotes,
          }),
        }),
      ),
      findById: jest.fn().mockResolvedValue(options.findByIdDoc ?? null),
      deleteOne: jest.fn().mockResolvedValue({}),
    };

    const eventCategoryModel = {
      exists: jest.fn().mockResolvedValue(options.categoryExists ?? true),
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            _id: categoryId,
            name: 'Wedding',
            colorCode: '#e11d48',
          },
        ]),
      }),
    };

    const bankAccountModel = {
      countDocuments: jest.fn().mockResolvedValue(options.bankCount ?? 1),
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            _id: bankId,
            bankName: 'BCA',
            accountNumber: '1234567890',
            accountHolderName: 'Fitri Nurrafika',
          },
        ]),
      }),
    };

    return {
      service: new EventsInvoicesService(
        eventInvoiceModel as never,
        eventCategoryModel as never,
        bankAccountModel as never,
      ),
      eventInvoiceModel,
      categoryId,
      bankId,
      paymentId,
      docId,
    };
  };

  it('menghitung grandTotal, totalPaid, remainingBalance, dan status otomatis dengan akurat', () => {
    const dpCase = computeFinancials({
      baseFee: 3500000,
      additionalItems: [{ price: 500000 }],
      discountType: 'PERCENT',
      discountValue: 10,
      paymentLogs: [{ amount: 1000000 }],
    });
    expect(dpCase).toEqual({
      subtotal: 4000000,
      discountAmount: 400000,
      grandTotal: 3600000,
      totalPaid: 1000000,
      remainingBalance: 2600000,
      status: 'DP',
    });

    const paidCase = computeFinancials({
      baseFee: 2000000,
      additionalItems: [],
      discountType: 'FIXED',
      discountValue: 0,
      paymentLogs: [{ amount: 1000000 }, { amount: 1000000 }],
    });
    expect(paidCase.status).toBe('PAID');
    expect(paidCase.remainingBalance).toBe(0);

    const draftCase = computeFinancials({
      baseFee: 2000000,
      additionalItems: [],
      discountType: 'FIXED',
      discountValue: 0,
      paymentLogs: [],
      requestedStatus: 'DRAFT',
    });
    expect(draftCase.status).toBe('DRAFT');
  });

  it('menormalisasi nomor HP WhatsApp Indonesia', () => {
    expect(normalizeWhatsappPhone('0812-3456-7890')).toBe('6281234567890');
    expect(normalizeWhatsappPhone('+62 812 3456 7890')).toBe('6281234567890');
  });

  it('mendeteksi bentrok jam acara dengan akurat', () => {
    expect(eventsTimesOverlap('09:00 - 14:00 WIB', '09:00 - 14:00')).toBe(true);
    expect(eventsTimesOverlap('09:00 - 14:00', '13:00 - 16:00')).toBe(true);
    expect(eventsTimesOverlap('10.00', '09:00 - 14:00')).toBe(true);
    expect(eventsTimesOverlap('', '09:00 - 14:00')).toBe(true);
    expect(eventsTimesOverlap('09:00 - 12:00', '12:00 - 15:00')).toBe(false);
    expect(eventsTimesOverlap('08:00 - 12:00', '18:00 - 21:00')).toBe(false);
  });

  it('meng-generate nomor invoice berikutnya berdasarkan tahun saja tanpa bulan', async () => {
    const { service } = setup({
      existingInvoices: [
        { invoiceNumber: 'INV/2026/001' },
        { invoiceNumber: 'INV/2026/004' },
        { invoiceNumber: 'INV/2026/11/009' },
      ],
    });

    const next = await service.generateNextInvoiceNumber('2026-11-26');
    expect(next).toBe('INV/2026/005');
  });

  it('membuat Event & Invoice baru dan menghitung total di backend', async () => {
    const { service, eventInvoiceModel, categoryId, bankId } = setup();

    const created = await service.create({
      invoiceDate: '2026-11-26',
      clientName: '  Budi & Ani ',
      clientPhone: '0812-3456-7890',
      eventCategoryId: categoryId.toString(),
      eventName: 'Wedding Budi & Ani',
      eventDate: '2026-12-12',
      eventTime: '09:00 - 14:00 WIB',
      venue: 'Hotel Mulia Jakarta',
      mainPackageName: 'MC Wedding Full Day',
      baseFee: 3500000,
      additionalItems: [{ name: 'Teapai', price: 500000 }],
      discountType: 'FIXED',
      discountValue: 250000,
      estimatedMandatoryCosts: { assistFee: 300000, operationalCost: 150000 },
      paymentLogs: [
        {
          date: '2026-11-26',
          amount: 1500000,
          bankAccountId: bankId.toString(),
          note: 'DP Tahap 1',
        },
      ],
    });

    expect(eventInvoiceModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        invoiceNumber: 'INV/2026/001',
        clientName: 'Budi & Ani',
        clientPhone: '6281234567890',
        grandTotal: 3750000,
        totalPaid: 1500000,
        remainingBalance: 2250000,
        status: 'DP',
        internalNotes: '',
      }),
    );
    expect(created.eventCategory?.name).toBe('Wedding');
    expect(created.paymentLogs[0].bankAccount?.bankName).toBe('BCA');
  });

  it('memvalidasi jadwal bentrok pada create dan mengizinkan jam berbeda atau status CANCELLED', async () => {
    const sameDayOccupied: SameDateEventMock[] = [
      {
        _id: new Types.ObjectId(),
        invoiceNumber: 'INV/2026/001',
        eventName: 'Wedding Budi & Ani',
        eventDate: '2026-12-12',
        eventTime: '09:00 - 14:00 WIB',
        status: 'DP',
      },
      {
        _id: new Types.ObjectId(),
        invoiceNumber: 'INV/2026/002',
        eventName: 'Event Batal',
        eventDate: '2026-12-12',
        eventTime: '18:00 - 21:00',
        status: 'CANCELLED',
      },
    ];

    const { service, categoryId, eventInvoiceModel } = setup({
      sameDateEvents: sameDayOccupied,
    });

    await expect(
      service.create({
        invoiceDate: '2026-11-26',
        clientName: 'Raka & Sinta',
        clientPhone: '081234567890',
        eventCategoryId: categoryId.toString(),
        eventName: 'Resepsi Raka & Sinta',
        eventDate: '2026-12-12',
        eventTime: '11:00 - 15:00',
        venue: 'Hotel Fairmont',
        baseFee: 4000000,
      }),
    ).rejects.toThrow(ConflictException);
    expect(eventInvoiceModel.create).not.toHaveBeenCalled();

    // Non-overlapping evening slot & ignored CANCELLED event should succeed
    await service.create({
      invoiceDate: '2026-11-26',
      clientName: 'Corporate Gala',
      clientPhone: '081234567891',
      eventCategoryId: categoryId.toString(),
      eventName: 'Gala Dinner Malam',
      eventDate: '2026-12-12',
      eventTime: '18:00 - 21:00',
      venue: 'Ritz-Carlton',
      baseFee: 5000000,
    });
    expect(eventInvoiceModel.create).toHaveBeenCalledTimes(1);

    // Creating directly as CANCELLED bypasses conflict validation
    await service.create({
      invoiceDate: '2026-11-26',
      clientName: 'Draft Batal',
      clientPhone: '081234567892',
      eventCategoryId: categoryId.toString(),
      eventName: 'Acara Batal',
      eventDate: '2026-12-12',
      eventTime: '09:00 - 14:00',
      venue: 'Ballroom',
      baseFee: 2000000,
      status: 'CANCELLED',
    });
    expect(eventInvoiceModel.create).toHaveBeenCalledTimes(2);
  });

  it('memvalidasi jadwal bentrok pada update dan mengecualikan dokumen yang sedang diedit', async () => {
    const categoryId = new Types.ObjectId();
    const currentId = new Types.ObjectId();
    const otherId = new Types.ObjectId();

    const currentDoc = {
      _id: currentId,
      invoiceNumber: 'INV/2026/010',
      invoiceDate: '2026-11-26',
      clientName: 'Raka & Sinta',
      clientPhone: '6281234567890',
      eventCategoryId: categoryId,
      eventName: 'Wedding Raka & Sinta',
      eventDate: '2026-12-12',
      eventTime: '09:00 - 13:00',
      venue: 'Hotel Mulia',
      mainPackageName: 'MC Wedding',
      mainPackageDescription: '',
      baseFee: 3000000,
      additionalItems: [],
      discountType: 'FIXED' as const,
      discountValue: 0,
      grandTotal: 3000000,
      estimatedMandatoryCosts: { assistFee: 0, operationalCost: 0 },
      paymentLogs: [],
      totalPaid: 0,
      remainingBalance: 3000000,
      status: 'UNPAID' as const,
      notes: '',
      createdByUserId: null,
      internalNotes: '',
      todos: { hMinus1Done: false, hPlus1Done: false },
      save: jest.fn().mockResolvedValue(undefined),
      toObject: () => currentDoc,
    };

    const { service } = setup({
      findByIdDoc: currentDoc,
      sameDateEvents: [
        {
          _id: currentId,
          invoiceNumber: 'INV/2026/010',
          eventName: 'Wedding Raka & Sinta',
          eventDate: '2026-12-12',
          eventTime: '09:00 - 13:00',
          status: 'UNPAID',
        },
        {
          _id: otherId,
          invoiceNumber: 'INV/2026/011',
          eventName: 'Gala Dinner PT Maju',
          eventDate: '2026-12-12',
          eventTime: '18:00 - 21:00',
          status: 'DP',
        },
      ],
    });

    // Updating venue without changing into another event's time succeeds (self excluded)
    await service.update(currentId.toString(), { venue: 'Grand Ballroom' });
    expect(currentDoc.save).toHaveBeenCalledTimes(1);

    // Moving time into occupied evening slot throws ConflictException
    await expect(
      service.update(currentId.toString(), { eventTime: '17:30 - 19:30' }),
    ).rejects.toThrow(ConflictException);
    expect(currentDoc.save).toHaveBeenCalledTimes(1);
  });

  it('memfilter daftar Event & Invoice berdasarkan rentang startDate dan endDate', async () => {
    const { service, eventInvoiceModel } = setup();

    await service.list({
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    });

    expect(eventInvoiceModel.find).toHaveBeenCalledWith({
      eventDate: {
        $gte: '2026-12-01',
        $lte: '2026-12-31',
      },
    });
  });

  it('menambah payment log dan mengubah status DP menjadi PAID saat lunas', async () => {
    const categoryId = new Types.ObjectId();
    const bankId = new Types.ObjectId();
    const docId = new Types.ObjectId();
    const mutableDoc = {
      _id: docId,
      invoiceNumber: 'INV/2026/001',
      invoiceDate: '2026-11-26',
      clientName: 'Budi & Ani',
      clientPhone: '6281234567890',
      eventCategoryId: categoryId,
      eventName: 'Wedding Budi & Ani',
      eventDate: '2026-12-12',
      eventTime: '09:00',
      venue: 'Hotel Mulia',
      mainPackageName: 'MC Wedding',
      mainPackageDescription: '',
      baseFee: 3000000,
      additionalItems: [],
      discountType: 'FIXED' as const,
      discountValue: 0,
      grandTotal: 3000000,
      estimatedMandatoryCosts: { assistFee: 0, operationalCost: 0 },
      paymentLogs: [
        {
          _id: new Types.ObjectId(),
          date: '2026-11-26',
          amount: 1000000,
          bankAccountId: bankId,
          note: 'DP',
        },
      ],
      totalPaid: 1000000,
      remainingBalance: 2000000,
      status: 'DP' as const,
      notes: '',
      createdByUserId: null,
      internalNotes: '',
      todos: { hMinus1Done: false, hPlus1Done: false },
      save: jest.fn().mockResolvedValue(undefined),
      toObject: () => mutableDoc,
    };

    const { service } = setup({ findByIdDoc: mutableDoc });
    const updated = await service.addPayment(docId.toString(), {
      date: '2026-12-10',
      amount: 2000000,
      bankAccountId: bankId.toString(),
      note: 'Pelunasan',
    });

    expect(mutableDoc.save).toHaveBeenCalled();
    expect(updated.totalPaid).toBe(3000000);
    expect(updated.remainingBalance).toBe(0);
    expect(updated.status).toBe('PAID');
  });

  it('menyimpan internalNotes opsional dan membatasinya hanya untuk pembuat invoice', async () => {
    const creatorId = new Types.ObjectId();
    const otherId = new Types.ObjectId();
    const creator = makeAuthUser(creatorId.toString(), 'Pembuat Invoice');
    const otherUser = makeAuthUser(otherId.toString(), 'Admin Lain');

    const { service: createService, categoryId, eventInvoiceModel } = setup();

    const createdWithoutNotes = await createService.create(
      {
        invoiceDate: '2026-11-26',
        clientName: 'Raka & Sinta',
        clientPhone: '081299988877',
        eventCategoryId: categoryId.toString(),
        eventName: 'Wedding Raka & Sinta',
        eventDate: '2026-12-20',
        venue: 'Hotel Indonesia Kempinski',
        baseFee: 4000000,
      },
      creator,
    );

    expect(createdWithoutNotes.createdByUserId).toBe(creator.id);
    expect(createdWithoutNotes.canViewInternalNotes).toBe(true);
    expect(createdWithoutNotes.internalNotes).toBe('');

    const createdWithNotes = await createService.create(
      {
        invoiceDate: '2026-11-26',
        clientName: 'Dian & Arya',
        clientPhone: '081299988878',
        eventCategoryId: categoryId.toString(),
        eventName: 'Wedding Dian & Arya',
        eventDate: '2026-12-21',
        venue: 'Four Seasons Jakarta',
        baseFee: 5000000,
        internalNotes: '  Deal komisi WO 10% khusus pembuat  ',
      },
      creator,
    );

    expect(eventInvoiceModel.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        createdByUserId: creatorId,
        internalNotes: 'Deal komisi WO 10% khusus pembuat',
      }),
    );
    expect(createdWithNotes.canViewInternalNotes).toBe(true);
    expect(createdWithNotes.internalNotes).toBe(
      'Deal komisi WO 10% khusus pembuat',
    );

    // Inspecting list/findOne by creator vs non-creator
    const storedCategoryId = new Types.ObjectId();
    const storedDoc = {
      _id: new Types.ObjectId(),
      invoiceNumber: 'INV/2026/010',
      invoiceDate: '2026-11-26',
      clientName: 'Dian & Arya',
      clientPhone: '6281299988878',
      eventCategoryId: storedCategoryId,
      eventName: 'Wedding Dian & Arya',
      eventDate: '2026-12-21',
      eventTime: '',
      venue: 'Four Seasons Jakarta',
      mainPackageName: 'MC',
      mainPackageDescription: '',
      baseFee: 5000000,
      additionalItems: [],
      discountType: 'FIXED' as const,
      discountValue: 0,
      grandTotal: 5000000,
      estimatedMandatoryCosts: { assistFee: 0, operationalCost: 0 },
      paymentLogs: [],
      totalPaid: 0,
      remainingBalance: 5000000,
      status: 'UNPAID' as const,
      notes: 'Catatan klien',
      createdByUserId: creatorId,
      internalNotes: 'Catatan rahasia pembuat',
      todos: { hMinus1Done: false, hPlus1Done: false },
      save: jest.fn().mockResolvedValue(undefined),
      toObject: () => storedDoc,
    };

    const { service: readService } = setup({
      findByIdDoc: storedDoc,
      findDocs: [storedDoc],
    });

    const creatorList = await readService.list({}, creator);
    expect(creatorList[0].canViewInternalNotes).toBe(true);
    expect(creatorList[0].internalNotes).toBe('Catatan rahasia pembuat');

    const otherList = await readService.list({}, otherUser);
    expect(otherList[0].canViewInternalNotes).toBe(false);
    expect(otherList[0].internalNotes).toBe('');

    const otherDetail = await readService.findOne(
      storedDoc._id.toString(),
      otherUser,
    );
    expect(otherDetail.canViewInternalNotes).toBe(false);
    expect(otherDetail.internalNotes).toBe('');

    await expect(
      readService.update(
        storedDoc._id.toString(),
        { internalNotes: 'Coba timpa' },
        otherUser,
      ),
    ).rejects.toThrow(ForbiddenException);

    // Non-creator updating unrelated field preserves creator's internalNotes
    const updatedByOther = await readService.update(
      storedDoc._id.toString(),
      { venue: 'Hotel Fairmont' },
      otherUser,
    );
    expect(storedDoc.internalNotes).toBe('Catatan rahasia pembuat');
    expect(updatedByOther.venue).toBe('Hotel Fairmont');
    expect(updatedByOther.canViewInternalNotes).toBe(false);
    expect(updatedByOther.internalNotes).toBe('');
  });
});
