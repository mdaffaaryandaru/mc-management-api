import { ForbiddenException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { UsersService } from './users.service';

const actor = (overrides: Partial<AuthUser>): AuthUser =>
  ({
    id: new Types.ObjectId().toString(),
    roleKey: 'admin',
    permissions: ['a_users.read'],
    ...overrides,
  }) as AuthUser;

describe('UsersService — batas akses juragan', () => {
  const budiId = new Types.ObjectId().toString();
  const sitiId = new Types.ObjectId().toString();
  const residentAccountIds = [budiId, sitiId];
  const superAdminId = new Types.ObjectId().toString();
  const otherId = new Types.ObjectId().toString();

  const setup = () => {
    const rows = [
      {
        _id: new Types.ObjectId(superAdminId),
        email: 'sa@example.com',
        roleKey: 'super_admin',
      },
      {
        _id: new Types.ObjectId(residentAccountIds[0]),
        email: 'budi@example.com',
        roleKey: 'user',
      },
    ];
    const userModel = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          skip: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              lean: jest.fn().mockResolvedValue(rows),
            }),
          }),
        }),
      }),
      countDocuments: jest.fn().mockResolvedValue(rows.length),
      findById: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(rows[0]),
      }),
      findOne: jest.fn().mockReturnValue({ sort: jest.fn(), lean: jest.fn() }),
    };
    const residentModel = {
      find: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest
            .fn()
            .mockResolvedValue(
              residentAccountIds.map((accountUserId) => ({ accountUserId })),
            ),
        }),
      }),
      exists: jest
        .fn()
        .mockImplementation((filter: { accountUserId: string }) =>
          Promise.resolve(
            residentAccountIds.includes(filter.accountUserId)
              ? { _id: 'resident-1' }
              : null,
          ),
        ),
    };
    const service = new UsersService(
      userModel as never,
      {} as never,
      residentModel as never,
      { get: jest.fn().mockReturnValue('sa@example.com') } as never,
    );
    return { service, userModel, residentModel };
  };

  it('juragan hanya melihat akun penghuni propertinya & tanpa super admin', async () => {
    const { service, residentModel } = setup();
    const owner = actor({});

    const res = await service.list({ page: 1, limit: 10 }, owner);

    expect(residentModel.find).toHaveBeenCalledWith({
      ownerId: owner.id,
      accountUserId: { $ne: null },
    });
    expect(res.items.map((u) => u.email)).toEqual(['budi@example.com']);
  });

  it('super admin melihat semua akun', async () => {
    const { service, residentModel } = setup();

    await service.list(
      { page: 1, limit: 10 },
      actor({ roleKey: 'super_admin' }),
    );

    expect(residentModel.find).not.toHaveBeenCalled();
  });

  it('juragan tidak bisa membuka profil super admin', async () => {
    const { service } = setup();

    await expect(service.findById(superAdminId, actor({}))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('juragan tidak bisa mengubah akun di luar propertinya', async () => {
    const { service } = setup();

    await expect(
      service.update(otherId, { name: 'X' }, actor({})),
    ).rejects.toThrow('bukan penghuni properti Anda');
  });

  it('juragan tidak bisa memberi role super admin', async () => {
    const { service } = setup();
    await expect(
      service.update(
        residentAccountIds[0],
        { roleKey: 'super_admin' },
        actor({}),
      ),
    ).rejects.toThrow('hanya dapat diberikan super admin');
  });
});
