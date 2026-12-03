import { Types } from 'mongoose';
import { ServiceCatalogsService } from './service-catalogs.service';

describe('ServiceCatalogsService', () => {
  const setup = (
    options: {
      exists?: boolean;
      findById?: unknown;
    } = {},
  ) => {
    const created = {
      _id: new Types.ObjectId(),
      name: 'MC Wedding Full Day',
      type: 'MAIN_PACKAGE' as const,
      defaultPrice: 3500000,
      description: 'Pendampingan penuh acara akad & resepsi.',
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
      service: new ServiceCatalogsService(model as never),
      model,
      created,
    };
  };

  it('membuat paket layanan dengan default type dan deskripsi rapi', async () => {
    const { service, model, created } = setup();

    const result = await service.create({
      name: '  MC Wedding Full Day  ',
      defaultPrice: 3500000,
      description: '  Pendampingan penuh acara akad & resepsi. ',
    });

    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'MC Wedding Full Day',
        type: 'MAIN_PACKAGE',
        defaultPrice: 3500000,
        description: 'Pendampingan penuh acara akad & resepsi.',
        isActive: true,
      }),
    );
    expect(result).toMatchObject({
      id: created._id.toString(),
      name: 'MC Wedding Full Day',
      type: 'MAIN_PACKAGE',
      defaultPrice: 3500000,
      isActive: true,
    });
  });

  it('memfilter list berdasarkan type dan activeOnly', async () => {
    const { service, model } = setup();

    await service.list({ type: 'ADDITIONAL', activeOnly: 'true' });

    expect(model.find).toHaveBeenCalledWith({
      type: 'ADDITIONAL',
      isActive: true,
    });
  });

  it('menolak nama layanan yang sudah ada', async () => {
    const { service } = setup({ exists: true });

    await expect(
      service.create({ name: 'MC Wedding Full Day', defaultPrice: 1000000 }),
    ).rejects.toThrow('sudah ada');
  });

  it('melempar NotFound saat id tidak valid', async () => {
    const { service } = setup();

    await expect(
      service.update('bukan-id', { name: 'Overtime' }),
    ).rejects.toThrow('tidak ditemukan');
  });
});
