import { NotFoundException } from '@nestjs/common';
import { Types, type Model } from 'mongoose';
import type { MenuGroupDocument } from './entities/menu-group.entity';
import type { MenuDocument } from './entities/menu.entity';
import { MenusService } from './menus.service';

describe('MenusService', () => {
  const setup = () => {
    const id1 = new Types.ObjectId();
    const id2 = new Types.ObjectId();

    const menuModel = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([
            {
              _id: id1,
              key: 'dashboard',
              title: 'Dashboard',
              subtitle: '',
              path: '/dashboard',
              icon: 'gauge',
              group: 'main',
              order: 10,
              isActive: true,
            },
            {
              _id: id2,
              key: 'a_users',
              title: 'User',
              subtitle: '',
              path: '/a_users',
              icon: 'person',
              group: 'administrator',
              order: 20,
              isActive: true,
            },
          ]),
        }),
      }),
      distinct: jest.fn().mockResolvedValue(['main', 'master_data']),
      bulkWrite: jest.fn().mockResolvedValue({ ok: 1 }),
    };

    const menuGroupModel = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([]),
        }),
      }),
      findOne: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(null),
      }),
      findOneAndUpdate: jest.fn().mockResolvedValue({
        key: 'master_data',
        title: 'Data Master MC',
        order: 15,
      }),
      bulkWrite: jest.fn().mockResolvedValue({ ok: 1 }),
    };

    const service = new MenusService(
      menuModel as unknown as Model<MenuDocument>,
      menuGroupModel as unknown as Model<MenuGroupDocument>,
    );

    return { service, menuModel, menuGroupModel, id1, id2 };
  };

  it('mengurutkan listGroups termasuk grup default dan distinct group berdasarkan order', async () => {
    const { service } = setup();

    const groups = await service.listGroups();

    expect(groups.map((g) => g.key)).toEqual([
      'main',
      'master_data',
      'administrator',
    ]);
    expect(groups[1]).toEqual({
      key: 'master_data',
      title: 'Master Data',
      order: 50,
    });
  });

  it('updateGroup melakukan upsert grup bawaan atau grup yang dipakai menu', async () => {
    const { service, menuGroupModel } = setup();

    const updated = await service.updateGroup('master_data', {
      title: 'Data Master MC',
      order: 15,
    });

    expect(menuGroupModel.findOneAndUpdate).toHaveBeenCalledWith(
      { key: 'master_data' },
      { $set: { key: 'master_data', title: 'Data Master MC', order: 15 } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
    expect(updated).toEqual({
      key: 'master_data',
      title: 'Data Master MC',
      order: 15,
    });
  });

  it('updateGroup menolak grup yang benar-benar tidak terdaftar', async () => {
    const { service } = setup();

    await expect(
      service.updateGroup('tidak_ada', { title: 'Test', order: 1 }),
    ).rejects.toThrow(NotFoundException);
  });

  it('reorder menjalankan bulkWrite pada group dan menu secara atomik', async () => {
    const { service, menuModel, menuGroupModel, id1, id2 } = setup();

    const result = await service.reorder({
      groups: [
        { key: 'administrator', title: 'Pengaturan Admin', order: 10 },
        { key: 'main', order: 20 },
      ],
      menus: [
        { id: id2.toString(), group: 'administrator', order: 10 },
        { id: id1.toString(), group: 'main', order: 20 },
      ],
    });

    expect(menuGroupModel.bulkWrite).toHaveBeenCalledTimes(1);
    expect(menuModel.bulkWrite).toHaveBeenCalledTimes(1);
    expect(result.menus).toHaveLength(2);
    expect(result.groups).toHaveLength(3);
  });
});
