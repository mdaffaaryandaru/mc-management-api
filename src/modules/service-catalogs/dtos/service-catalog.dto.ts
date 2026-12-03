import {
  IsBoolean,
  IsIn,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  SERVICE_CATALOG_TYPES,
  type ServiceCatalogType,
} from '../entities/service-catalog.entity';

export class CreateServiceCatalogDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsIn(SERVICE_CATALOG_TYPES, {
    message: 'type harus MAIN_PACKAGE atau ADDITIONAL',
  })
  type?: ServiceCatalogType;

  @IsOptional()
  @ValidateIf((_, val) => val !== null && val !== undefined && val !== '')
  @IsMongoId({ message: 'eventCategoryId tidak valid' })
  eventCategoryId?: string | null;

  @IsNumber()
  @Min(0)
  defaultPrice!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateServiceCatalogDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsIn(SERVICE_CATALOG_TYPES, {
    message: 'type harus MAIN_PACKAGE atau ADDITIONAL',
  })
  type?: ServiceCatalogType;

  @IsOptional()
  @ValidateIf((_, val) => val !== null && val !== undefined && val !== '')
  @IsMongoId({ message: 'eventCategoryId tidak valid' })
  eventCategoryId?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  defaultPrice?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class QueryServiceCatalogDto {
  @IsOptional()
  @IsIn(SERVICE_CATALOG_TYPES, {
    message: 'type harus MAIN_PACKAGE atau ADDITIONAL',
  })
  type?: ServiceCatalogType;

  @IsOptional()
  @IsIn(['true', 'false'])
  activeOnly?: 'true' | 'false';

  @IsOptional()
  @IsMongoId({ message: 'eventCategoryId tidak valid' })
  eventCategoryId?: string;
}
