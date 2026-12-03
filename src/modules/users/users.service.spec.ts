import { Types } from 'mongoose';
import { UsersService } from './users.service';

describe('UsersService.remove', () => {
  const targetId = new Types.ObjectId().toString();
  const currentUserId = new Types.ObjectId().toString();

  const setup = (user: {
    roleKey: string;
    isActive: boolean;
    refreshTokens: string[];
  }) => {
    const userDoc = {
      _id: new Types.ObjectId(targetId),
      save: jest.fn().mockResolvedValue(undefined),
      ...user,
    };
    const userModel = {
      findById: jest.fn().mockResolvedValue(userDoc),
      countDocuments: jest.fn().mockResolvedValue(2),
      findOne: jest
        .fn()
        .mockReturnValue({ lean: jest.fn().mockResolvedValue(null) }),
      findByIdAndDelete: jest.fn().mockResolvedValue(userDoc),
    };
    const configService = {
      get: jest.fn().mockReturnValue('admin.kos@kosjuragan.go.id'),
    };
    return {
      service: new UsersService(
        userModel as never,
        {} as never,
        {} as never,
        configService as never,
      ),
      userModel,
      userDoc,
    };
  };

  it('menonaktifkan akun role user, bukan menghapusnya', async () => {
    const { service, userModel, userDoc } = setup({
      roleKey: 'user',
      isActive: true,
      refreshTokens: ['token'],
    });

    const result = await service.remove(targetId, currentUserId);

    expect(userDoc.isActive).toBe(false);
    expect(userDoc.refreshTokens).toEqual([]);
    expect(userDoc.save).toHaveBeenCalled();
    expect(userModel.findByIdAndDelete).not.toHaveBeenCalled();
    expect(result.message).toContain('dinonaktifkan');
  });
});
