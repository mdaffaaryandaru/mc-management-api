import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches } from 'class-validator';

// ponytail: ID mobile regex with whitespace/dash normalization; upgrade to libphonenumber if multi-country.
const cleanPhone = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const cleaned = value.replace(/[\s-]/g, '').trim();
  return cleaned === '' ? undefined : cleaned;
};

const PHONE_REGEX = /^(\+?62|0)8[1-9][0-9]{6,11}$/;

/** Field opsional profil akun pengguna (kredensial dasar). */
export class UserProfileDto {
  @IsOptional()
  @IsString()
  @Matches(PHONE_REGEX, { message: 'Nomor telepon tidak valid.' })
  @Transform(cleanPhone)
  phone?: string;

  @IsOptional()
  @IsString()
  avatarFileId?: string;
}
