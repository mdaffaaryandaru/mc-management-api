import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export class CreateIncomeCategoryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  @IsOptional()
  @IsString()
  @Matches(HEX_COLOR, { message: 'colorCode harus format hex, contoh #0284c7' })
  colorCode?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateIncomeCategoryDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(HEX_COLOR, { message: 'colorCode harus format hex, contoh #0284c7' })
  colorCode?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class QueryIncomeCategoryDto {
  @IsOptional()
  @IsIn(['true', 'false'])
  activeOnly?: 'true' | 'false';
}
