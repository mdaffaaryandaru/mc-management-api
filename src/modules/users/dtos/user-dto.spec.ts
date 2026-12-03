import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateUserDto } from './create-user.dto';
import { LoginDto } from '../../auth/dtos/auth.dto';

describe('CreateUserDto & UserProfileDto Validation', () => {
  const baseValidUser = {
    name: 'Budi Santoso',
    email: 'budi@kemdikbud.go.id',
    password: 'Password123!',
    roleKey: 'custom_role_pengawas',
  };

  it('harus menerima roleKey kustom baru (dinamis)', async () => {
    const dto = plainToInstance(CreateUserDto, baseValidUser);
    const errors = await validate(dto);
    expect(errors.length).toBe(0);
    expect(dto.roleKey).toBe('custom_role_pengawas');
  });

  it('harus menerima phone kosong (di-transform ke undefined)', async () => {
    const dto = plainToInstance(CreateUserDto, {
      ...baseValidUser,
      phone: '   ',
    });
    const errors = await validate(dto);
    expect(errors.length).toBe(0);
    expect(dto.phone).toBeUndefined();
  });

  it('harus membersihkan spasi dan tanda minus pada nomor HP valid', async () => {
    const dto = plainToInstance(CreateUserDto, {
      ...baseValidUser,
      phone: '0812-3456-7890',
    });
    const errors = await validate(dto);
    expect(errors.length).toBe(0);
    expect(dto.phone).toBe('081234567890');
  });

  it('harus menolak nomor HP yang tidak sesuai format Indonesia', async () => {
    const dto = plainToInstance(CreateUserDto, {
      ...baseValidUser,
      phone: '123456',
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'phone')).toBe(true);
  });

  it('LoginDto harus valid menggunakan identifier nomor HP atau email', async () => {
    const loginByPhone = plainToInstance(LoginDto, {
      identifier: '081234567890',
      password: 'Password123!',
    });
    expect((await validate(loginByPhone)).length).toBe(0);

    const loginByEmail = plainToInstance(LoginDto, {
      email: 'budi@kemdikbud.go.id',
      password: 'Password123!',
    });
    expect((await validate(loginByEmail)).length).toBe(0);
  });
});
