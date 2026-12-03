import { IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';

export class LoginDto {
  /** Identifier login: dapat berupa alamat surel atau nomor handphone */
  @IsOptional()
  @IsString()
  identifier?: string;

  /** Fallback surel untuk backwards-compatibility */
  @IsOptional()
  @IsString()
  email?: string;

  /** Fallback nomor telepon */
  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  @IsNotEmpty({ message: 'Kata sandi wajib diisi.' })
  password!: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  oldPassword!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}
