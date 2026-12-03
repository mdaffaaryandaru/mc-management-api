import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { REGION_LEVELS } from '../entities/region.entity';

export class QueryRegionDto {
  /** 1 negara, 2 provinsi, 3 kota/kabupaten, 4 kecamatan, 5 kelurahan/desa. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn(REGION_LEVELS)
  level?: number;

  /** ID induk langsung; dipakai untuk cascade (provinsi → kota → kecamatan). */
  @IsOptional()
  @IsMongoId()
  parent?: string;

  @IsOptional() @IsString() q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page: number = 1;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit: number = 50;
}
