import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const DASHBOARD_TODO_TYPES = ['H_MINUS_1', 'H_PLUS_1'] as const;
export type DashboardTodoType = (typeof DASHBOARD_TODO_TYPES)[number];

const trimToUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

const trimToNullable = ({ value }: { value: unknown }) => {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

export class DashboardSummaryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;
}

export class UpdateDashboardTodoDto {
  @IsIn(DASHBOARD_TODO_TYPES, {
    message: 'Tipe tugas harus H_MINUS_1 atau H_PLUS_1.',
  })
  type!: DashboardTodoType;

  @IsBoolean({ message: 'Status selesai harus berupa boolean.' })
  done!: boolean;
}

export class CreateManualTodoDto {
  @IsString({ message: 'Judul catatan/tugas harus berupa teks.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1, { message: 'Judul catatan/tugas wajib diisi.' })
  @MaxLength(200, { message: 'Judul maksimal 200 karakter.' })
  title!: string;

  @IsOptional()
  @IsString({ message: 'Catatan harus berupa teks.' })
  @Transform(trimToUndefined)
  @MaxLength(1000, { message: 'Catatan maksimal 1000 karakter.' })
  note?: string;

  @IsOptional()
  @Transform(trimToNullable)
  @IsString({ message: 'Tanggal target tidak valid.' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Format tanggal target harus YYYY-MM-DD.',
  })
  dueDate?: string | null;
}

export class UpdateManualTodoDto {
  @IsOptional()
  @IsString({ message: 'Judul catatan/tugas harus berupa teks.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1, { message: 'Judul catatan/tugas wajib diisi.' })
  @MaxLength(200, { message: 'Judul maksimal 200 karakter.' })
  title?: string;

  @IsOptional()
  @IsString({ message: 'Catatan harus berupa teks.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(1000, { message: 'Catatan maksimal 1000 karakter.' })
  note?: string;

  @IsOptional()
  @Transform(trimToNullable)
  @IsString({ message: 'Tanggal target tidak valid.' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Format tanggal target harus YYYY-MM-DD.',
  })
  dueDate?: string | null;

  @IsOptional()
  @IsBoolean({ message: 'Status selesai harus berupa boolean.' })
  done?: boolean;
}
