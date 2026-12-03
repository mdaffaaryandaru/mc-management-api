import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export class UpdateBrandingDto {
  @IsOptional()
  @Matches(HEX_COLOR, { message: 'Warna latar harus hex, contoh #87CEEB.' })
  loginBackground?: string;

  @IsOptional()
  @Matches(HEX_COLOR, { message: 'Warna aksen harus hex, contoh #9B1C1C.' })
  accent?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  footerText?: string;

  @IsOptional()
  @IsString()
  @Matches(/^data:image\/(png|jpeg|webp);base64,/, {
    message: 'Banner harus berupa gambar JPG, PNG, atau WEBP.',
  })
  @MaxLength(9_500_000)
  loginBannerDataUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  loginBannerName?: string | null;
}
