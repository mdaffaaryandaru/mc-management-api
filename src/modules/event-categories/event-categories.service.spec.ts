import { Types } from 'mongoose';
import { EventCategoriesService } from './event-categories.service';

describe('EventCategoriesService', () => {
  const setup = (options: {
    exists?: boolean;
    findById?: unknown;
  } = {}) => {
    const created = {
      _id: new Types.ObjectId(),
      name: 'Wedding',
      colorCode: '#6366f1',
      defaultDurationHours: 2,
      isActive: true,
    };
    const chain = {
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([]),
    };
    const model = {
      find: jest.fn().mockReturnValue(chain),
      exists: jest.fn().mockResolvedValue(options.exists ?? false),
      create: jest.fn().mockResolvedValue(created),
      findById: jest.fn().mockResolvedValue(options.findById ?? null),
      deleteOne: jest.fn().mockResolvedValue({}),
    };
    return {
      service: new EventCategoriesService(model as never),
      model,
      created,
    };
  };

  it('membuat kategori dengan warna & durasi default', async () => {
    const { service, model, created } = setup();

    const result = await service.create({ name: 'Wedding' });

    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Wedding',
        colorCode: '#6366f1',
        defaultDurationHours: 2,
        isActive: true,
      }),
    );
    expect(result).toMatchObject({
      id: created._id.toString(),
      name: 'Wedding',
      colorCode: '#6366f1',
      defaultDurationHours: 2,
      isActive: true,
    });
  });

  it('menolak nama kategori yang sudah ada', async () => {
    const { service } = setup({ exists: true });

    await expect(service.create({ name: 'Wedding' })).rejects.toThrow(
      'sudah ada',
    );
  });

  it('melempar NotFound saat id tidak valid', async () => {
    const { service } = setup();

    await expect(service.update('bukan-id', { name: 'X' })).rejects.toThrow(
      'tidak ditemukan',
    );
  });
});
