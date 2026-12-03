import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { Model } from 'mongoose';
import { UserDocument } from '../../../modules/users/entities/user.entity';

export async function seedAdmin(
  userModel: Model<UserDocument>,
  configService: ConfigService,
) {
  const email = configService
    .get<string>('ADMIN_DEFAULT_EMAIL', 'fitrinurrafika@mc.go.id')
    .trim()
    .toLowerCase();
  const password = configService.get<string>('ADMIN_DEFAULT_PASSWORD');

  if (!password) return false;

  const existing = await userModel.exists({ email });
  if (existing) return false;

  // ponytail: seed super admin with basic credentials only; profile extensions belong in master collections
  await userModel.create({
    name: 'Administrator',
    email,
    passwordHash: await bcrypt.hash(password, 12),
    roleKey: 'super_admin',
    phone: '',
    isActive: true,
    mustChangePassword: true,
    prefs: { sessionTimeout: 30 },
  });

  return true;
}
