import { Types } from 'mongoose';
import { RegionsService } from './regions.service';

describe('RegionsService', () => {
  const provinceId = new Types.ObjectId().toString();

  const setup = (rows: Record<string, unknown>[] = []) => {
    const chain = {
      select: jest.fn().mockReturnThis(),
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue(rows),
    };
    const regionModel = {
      find: jest.fn().mockReturnValue(chain),
      countDocuments: jest.fn().mockResolvedValue(rows.length),
    };
    return { service: new RegionsService(regionModel as never), regionModel };
  };

  it('memfilter kota berdasarkan provinsi dan memetakan field ke bentuk API', async () => {
    const countryId = new Types.ObjectId();
    const row = {
      _id: new Types.ObjectId(),
      name: 'KOTA BANDUNG',
      type: 'Kota',
      code: '3273',
      level: 3,
      parent: new Types.ObjectId(provinceId),
      parent_name: 'JAWA BARAT',
      parent_type: 'Provinsi',
      p_country: countryId,
      p_country_name: 'INDONESIA',
      p_province: new Types.ObjectId(provinceId),
      p_province_name: 'JAWA BARAT',
    };
    const { service, regionModel } = setup([row]);

    const result = await service.list({
      level: 3,
      parent: provinceId,
      page: 1,
      limit: 50,
    });

    const filter = regionModel.find.mock.calls[0][0] as {
      level: number;
      parent: Types.ObjectId;
    };
    expect(filter.level).toBe(3);
    expect(filter.parent.toString()).toBe(provinceId);
    expect(result.items[0]).toMatchObject({
      id: row._id.toString(),
      name: 'KOTA BANDUNG',
      level: 3,
      parentId: provinceId,
      parentName: 'JAWA BARAT',
      provinceId,
      provinceName: 'JAWA BARAT',
      countryId: countryId.toString(),
      countryName: 'INDONESIA',
    });
    expect(result.items[0]).not.toHaveProperty('p_province');
  });

  it('melempar NotFound saat id wilayah tidak valid', async () => {
    const { service } = setup();

    await expect(service.findOne('bukan-object-id')).rejects.toThrow(
      'Wilayah tidak ditemukan.',
    );
  });
});
