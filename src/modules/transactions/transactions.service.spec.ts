import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TransactionsService } from './transactions.service';

describe('TransactionsService', () => {
  const setup = (
    options: {
      expenseCatFound?: boolean;
      incomeCatDoc?: {
        _id: Types.ObjectId;
        isSystemDefault: boolean;
        name: string;
      } | null;
      eventExists?: boolean;
    } = {},
  ) => {
    const expenseCatId = new Types.ObjectId();
    const incomeCatId = new Types.ObjectId();
    const eventId = new Types.ObjectId();
    const txId = new Types.ObjectId();

    const storedDoc = {
      _id: txId,
      type: 'EXPENSE' as const,
      date: '2026-11-26',
      amount: 300000,
      categoryId: expenseCatId,
      eventInvoiceId: eventId,
      description: 'Fee asisten wedding Budi & Ani',
      createdAt: new Date('2026-11-26T10:00:00Z'),
    };

    const transactionModel = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([storedDoc]),
        }),
      }),
      create: jest.fn().mockResolvedValue({
        toObject: () => storedDoc,
      }),
      findById: jest.fn().mockResolvedValue(null),
      deleteOne: jest.fn().mockResolvedValue({}),
    };

    const expenseCategoryModel = {
      findById: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest
            .fn()
            .mockResolvedValue(
              options.expenseCatFound === false ? null : { _id: expenseCatId },
            ),
        }),
      }),
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            _id: expenseCatId,
            name: 'Fee Assist',
            colorCode: '#7c3aed',
            icon: 'users',
            isMandatoryEventCost: true,
            isActive: true,
          },
        ]),
      }),
    };

    const incomeCategoryModel = {
      findById: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue(
            options.incomeCatDoc !== undefined
              ? options.incomeCatDoc
              : {
                  _id: incomeCatId,
                  isSystemDefault: false,
                  name: 'Non-MC',
                },
          ),
        }),
      }),
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([]),
      }),
    };

    const eventInvoiceModel = {
      exists: jest.fn().mockResolvedValue(options.eventExists ?? true),
      find: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([
            {
              _id: eventId,
              invoiceNumber: 'INV/2026/11/001',
              eventName: 'Wedding Budi & Ani',
              clientName: 'Budi & Ani',
              eventDate: '2026-11-28',
              status: 'DP',
            },
          ]),
        }),
      }),
    };

    return {
      service: new TransactionsService(
        transactionModel as never,
        expenseCategoryModel as never,
        incomeCategoryModel as never,
        eventInvoiceModel as never,
      ),
      transactionModel,
      expenseCatId,
      incomeCatId,
      eventId,
    };
  };

  it('membuat transaksi pengeluaran dengan tautan ke EventInvoice', async () => {
    const { service, transactionModel, expenseCatId, eventId } = setup();

    const created = await service.create({
      type: 'EXPENSE',
      date: '2026-11-26',
      amount: 300000,
      categoryId: expenseCatId.toString(),
      eventInvoiceId: eventId.toString(),
      description: 'Fee asisten wedding Budi & Ani',
    });

    expect(transactionModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'EXPENSE',
        date: '2026-11-26',
        amount: 300000,
      }),
    );
    expect(created.category?.name).toBe('Fee Assist');
    expect(created.eventInvoice?.invoiceNumber).toBe('INV/2026/11/001');
  });

  it('menolak pemasukan manual yang memakai kategori sistem MC', async () => {
    const mcId = new Types.ObjectId();
    const { service } = setup({
      incomeCatDoc: { _id: mcId, isSystemDefault: true, name: 'MC' },
    });

    await expect(
      service.create({
        type: 'INCOME',
        date: '2026-11-26',
        amount: 500000,
        categoryId: mcId.toString(),
        description: 'Manual MC test',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('menolak pemasukan manual yang ditautkan ke EventInvoice', async () => {
    const { service, incomeCatId, eventId } = setup();

    await expect(
      service.create({
        type: 'INCOME',
        date: '2026-11-26',
        amount: 500000,
        categoryId: incomeCatId.toString(),
        eventInvoiceId: eventId.toString(),
        description: 'Endorsement',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('memfilter daftar transaksi mode bulanan dengan prefix YYYY-MM-', async () => {
    const { service, transactionModel } = setup();

    const items = await service.list({
      mode: 'monthly',
      month: 11,
      year: 2026,
      search: 'wedding',
    });

    expect(transactionModel.find).toHaveBeenCalledWith({
      date: { $regex: '^2026-11-' },
    });
    expect(items).toHaveLength(1);
  });
});
