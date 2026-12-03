import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * Profil milik sendiri (juragan). Email & role tidak bisa diubah dari sini.
 * Nomor WhatsApp boleh dikosongkan; bank opsional agar bisa diisi bertahap.
 */
export class UpdateProfileDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @Matches(/^$|^(\+62|62|0)[0-9]{8,14}$/, {
    message: 'Nomor WhatsApp tidak valid. Contoh: 081234567890',
  })
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  businessName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  bankName?: string;

  @IsOptional()
  @IsString()
  @Matches(/^$|^[0-9]{6,30}$/, {
    message: 'Nomor rekening hanya boleh angka (6-30 digit).',
  })
  bankAccountNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  bankAccountHolder?: string;
}
