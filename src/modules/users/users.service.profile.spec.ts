import { Types } from 'mongoose';
import { UsersService } from './users.service';

describe('UsersService.updateProfile', () => {
  const userId = new Types.ObjectId().toString();

  const setup = () => {
    const userDoc = {
      _id: new Types.ObjectId(userId),
      name: 'Lama',
      email: 'juragan@kosjuragan.co.id',
      roleKey: 'user',
      phone: '081200000000',
      businessName: '',
      bankName: '',
      bankAccountNumber: '',
      bankAccountHolder: '',
      avatarFileId: null as string | null,
      save: jest.fn().mockResolvedValue(undefined),
    };
    const userModel = {
      findById: jest.fn().mockResolvedValue(userDoc),
      findOne: jest.fn().mockResolvedValue(null),
    };
    const service = new UsersService(
      userModel as never,
      {} as never,
      {} as never,
      {} as never,
    );
    jest.spyOn(service, 'getAuthUser').mockResolvedValue({} as never);
    return { service, userDoc, userModel };
  };

  it('menyimpan nama, WA ternormalisasi, brand, dan rekening tanpa mengubah email/role', async () => {
    const { service, userDoc, userModel } = setup();

    await service.updateProfile(userId, {
      name: '  Budi Santoso ',
      phone: '+62 812-3456-7890',
      businessName: ' Kos Barokah ',
      bankName: 'BCA',
      bankAccountNumber: '1234567890',
      bankAccountHolder: 'Budi Santoso',
    });

    expect(userDoc.name).toBe('Budi Santoso');
    expect(userDoc.phone).toBe('+6281234567890');
    expect(userDoc.businessName).toBe('Kos Barokah');
    expect(userDoc.bankName).toBe('BCA');
    expect(userDoc.bankAccountNumber).toBe('1234567890');
    expect(userDoc.email).toBe('juragan@kosjuragan.co.id');
    expect(userDoc.roleKey).toBe('user');
    expect(userModel.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ phone: { $in: expect.any(Array) } }),
    );
    expect(userDoc.save).toHaveBeenCalled();
  });

  it('menolak nomor WhatsApp milik akun lain', async () => {
    const { service, userModel } = setup();
    userModel.findOne.mockResolvedValue({ _id: new Types.ObjectId() });

    await expect(
      service.updateProfile(userId, { name: 'Budi', phone: '081299999999' }),
    ).rejects.toThrow('Nomor telepon sudah digunakan.');
  });

  it('memperbarui avatarFileId dan memanggil save', async () => {
    const { service, userDoc } = setup();

    await service.updateAvatar(userId, 'avatar-uuid.jpg');

    expect(userDoc.avatarFileId).toBe('avatar-uuid.jpg');
    expect(userDoc.save).toHaveBeenCalled();
  });
});
