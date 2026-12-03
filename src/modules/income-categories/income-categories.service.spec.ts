import { Types } from 'mongoose';
import { IncomeCategoriesService } from './income-categories.service';

describe('IncomeCategoriesService', () => {
  const setup = (
    options: {
      exists?: boolean;
      findById?: unknown;
    } = {},
  ) => {
    const created = {
      _id: new Types.ObjectId(),
      name: 'Endorsement',
      colorCode: '#0284c7',
      isSystemDefault: false,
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
      deleteOne: jest.fn().mockResolvedValue({}),
    };
    return {
      service: new IncomeCategoriesService(model as never),
      model,
      created,
    };
  };

  it('membuat kategori pemasukan non-sistem dengan warna default', async () => {
    const { service, model, created } = setup();

    const result = await service.create({ name: '  Endorsement  ' });

    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Endorsement',
        colorCode: '#0284c7',
        isSystemDefault: false,
        isActive: true,
      }),
    );
    expect(result).toMatchObject({
      id: created._id.toString(),
      name: 'Endorsement',
      isSystemDefault: false,
      isActive: true,
    });
  });

  it('menolak penghapusan kategori sistem default (MC)', async () => {
    const systemDoc = {
      _id: new Types.ObjectId(),
      name: 'MC',
      colorCode: '#e11d48',
      isSystemDefault: true,
      isActive: true,
    };
    const { service, model } = setup({ findById: systemDoc });

    await expect(service.remove(systemDoc._id.toString())).rejects.toThrow(
      'tidak dapat dihapus',
    );
    expect(model.deleteOne).not.toHaveBeenCalled();
  });

  it('mengizinkan ubah warna kategori sistem default tetapi mengunci nama dan status aktif', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const systemDoc = {
      _id: new Types.ObjectId(),
      name: 'MC',
      colorCode: '#e11d48',
      isSystemDefault: true,
      isActive: true,
      save,
    };
    const { service } = setup({ findById: systemDoc });

    await expect(
      service.update(systemDoc._id.toString(), { name: 'MC Baru' }),
    ).rejects.toThrow('Nama kategori sistem default');

    await expect(
      service.update(systemDoc._id.toString(), { isActive: false }),
    ).rejects.toThrow('harus tetap aktif');

    const updated = await service.update(systemDoc._id.toString(), {
      colorCode: '#7c3aed',
    });
    expect(save).toHaveBeenCalled();
    expect(updated.colorCode).toBe('#7c3aed');
  });

  it('menolak nama kategori yang sudah ada', async () => {
    const { service } = setup({ exists: true });

    await expect(service.create({ name: 'MC' })).rejects.toThrow('sudah ada');
  });
});
