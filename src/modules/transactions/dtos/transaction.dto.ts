import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  TRANSACTION_TYPES,
  type TransactionType,
} from '../entities/transaction.entity';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const TRANSACTION_PERIOD_MODES = ['monthly', 'yearly', 'all'] as const;
export type TransactionPeriodMode = (typeof TRANSACTION_PERIOD_MODES)[number];

export class CreateTransactionDto {
  @IsIn(TRANSACTION_TYPES)
  type!: TransactionType;

  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'Tanggal transaksi harus berformat YYYY-MM-DD.',
  })
  date!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(1, { message: 'Nominal transaksi minimal Rp 1.' })
  amount!: number;

  @IsMongoId({ message: 'Kategori transaksi tidak valid.' })
  categoryId!: string;

  @IsOptional()
  @ValidateIf(
    (_, value) => value !== null && value !== undefined && value !== '',
  )
  @IsMongoId({ message: 'Event/Invoice tertaut tidak valid.' })
  eventInvoiceId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class UpdateTransactionDto {
  @IsOptional()
  @IsIn(TRANSACTION_TYPES)
  type?: TransactionType;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'Tanggal transaksi harus berformat YYYY-MM-DD.',
  })
  date?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1, { message: 'Nominal transaksi minimal Rp 1.' })
  amount?: number;

  @IsOptional()
  @IsMongoId({ message: 'Kategori transaksi tidak valid.' })
  categoryId?: string;

  @IsOptional()
  @ValidateIf(
    (_, value) => value !== null && value !== undefined && value !== '',
  )
  @IsMongoId({ message: 'Event/Invoice tertaut tidak valid.' })
  eventInvoiceId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class QueryTransactionDto {
  @IsOptional()
  @IsIn(TRANSACTION_TYPES)
  type?: TransactionType;

  @IsOptional()
  @IsIn(TRANSACTION_PERIOD_MODES)
  mode?: TransactionPeriodMode;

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

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'startDate harus berformat YYYY-MM-DD.',
  })
  startDate?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'endDate harus berformat YYYY-MM-DD.',
  })
  endDate?: string;

  @IsOptional()
  @IsMongoId()
  categoryId?: string;

  @IsOptional()
  @IsMongoId()
  eventInvoiceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}
