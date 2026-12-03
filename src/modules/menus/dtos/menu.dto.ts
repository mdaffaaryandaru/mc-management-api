import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateMenuDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[a-z0-9_-]+$/, {
    message:
      'Key hanya boleh berisi huruf kecil, angka, garis bawah, dan tanda hubung',
  })
  key!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  subtitle?: string;

  @IsString()
  @Matches(/^\/[a-zA-Z0-9_\-/]*$/, {
    message:
      'Path harus diawali dengan tanda "/" (contoh: /pendaftar atau /a_custom)',
  })
  path!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9_-]+$/, {
    message:
      'Group hanya boleh berisi huruf kecil, angka, garis bawah, dan tanda hubung',
  })
  group?: string;

  @IsOptional()
  @IsNumber()
  order?: number;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateMenuDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  subtitle?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9_-]+$/, {
    message:
      'Group hanya boleh berisi huruf kecil, angka, garis bawah, dan tanda hubung',
  })
  group?: string;

  @IsOptional()
  @IsNumber()
  order?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  icon?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateMenuGroupDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[a-z0-9_-]+$/, {
    message:
      'Key group hanya boleh huruf kecil, angka, garis bawah, dan tanda hubung',
  })
  key!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  title!: string;

  @IsOptional()
  @IsNumber()
  order?: number;
}

export class UpdateMenuGroupDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  title?: string;

  @IsOptional()
  @IsNumber()
  order?: number;
}

export class ReorderGroupItemDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[a-z0-9_-]+$/, {
    message:
      'Key group hanya boleh huruf kecil, angka, garis bawah, dan tanda hubung',
  })
  key!: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  title?: string;

  @IsNumber()
  order!: number;
}

export class ReorderMenuItemDto {
  @IsString()
  @MinLength(1)
  id!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9_-]+$/, {
    message:
      'Group hanya boleh berisi huruf kecil, angka, garis bawah, dan tanda hubung',
  })
  group?: string;

  @IsNumber()
  order!: number;
}

export class ReorderMenusDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReorderGroupItemDto)
  groups?: ReorderGroupItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReorderMenuItemDto)
  menus?: ReorderMenuItemDto[];
}
