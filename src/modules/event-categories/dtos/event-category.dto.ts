import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export class CreateEventCategoryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  @IsOptional()
  @IsString()
  @Matches(HEX_COLOR, { message: 'colorCode harus format hex, contoh #6366f1' })
  colorCode?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(24)
  defaultDurationHours?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateEventCategoryDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(HEX_COLOR, { message: 'colorCode harus format hex, contoh #6366f1' })
  colorCode?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(24)
  defaultDurationHours?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
