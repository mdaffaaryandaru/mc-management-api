import { Types } from 'mongoose';
import { BankAccountsService } from './bank-accounts.service';

describe('BankAccountsService', () => {
  const setup = (
    options: {
      exists?: boolean;
      findById?: unknown;
    } = {},
  ) => {
    const created = {
      _id: new Types.ObjectId(),
      bankName: 'BCA',
      accountNumber: '1234567890',
      accountHolderName: 'Fitri Nurrafika',
      isPrimary: true,
      isActive: true,
    };
    const chain = {
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([created]),
    };
    const model = {
      find: jest.fn().mockReturnValue(chain),
      exists: jest.fn().mockResolvedValue(options.exists ?? false),
      create: jest.fn().mockResolvedValue(created),
      findById: jest.fn().mockResolvedValue(options.findById ?? null),
      updateMany: jest.fn().mockResolvedValue({}),
      deleteOne: jest.fn().mockResolvedValue({}),
    };
    return {
      service: new BankAccountsService(model as never),
      model,
      created,
    };
  };

  it('membuat rekening utama dan menonaktifkan flag utama pada rekening lain', async () => {
    const { service, model, created } = setup();

    const result = await service.create({
      bankName: '  BCA ',
      accountNumber: ' 1234567890 ',
      accountHolderName: ' Fitri Nurrafika ',
      isPrimary: true,
    });

    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({
        bankName: 'BCA',
        accountNumber: '1234567890',
        accountHolderName: 'Fitri Nurrafika',
        isPrimary: true,
        isActive: true,
      }),
    );
    expect(model.updateMany).toHaveBeenCalledWith(
      { _id: { $ne: created._id }, isPrimary: true },
      { $set: { isPrimary: false } },
    );
    expect(result).toMatchObject({
      id: created._id.toString(),
      bankName: 'BCA',
      isPrimary: true,
    });
  });

  it('menolak rekening utama yang berstatus nonaktif', async () => {
    const { service } = setup();

    await expect(
      service.create({
        bankName: 'Mandiri',
        accountNumber: '9876543210',
        accountHolderName: 'Fitri Nurrafika',
        isPrimary: true,
        isActive: false,
      }),
    ).rejects.toThrow('harus berstatus aktif');
  });

  it('menolak duplikasi bankName + accountNumber', async () => {
    const { service } = setup({ exists: true });

    await expect(
      service.create({
        bankName: 'BCA',
        accountNumber: '1234567890',
        accountHolderName: 'Fitri',
      }),
    ).rejects.toThrow('sudah terdaftar');
  });

  it('memfilter list berdasarkan activeOnly dan primaryOnly', async () => {
    const { service, model } = setup();

    await service.list({ activeOnly: 'true', primaryOnly: 'true' });

    expect(model.find).toHaveBeenCalledWith({
      isActive: true,
      isPrimary: true,
    });
  });
});
