import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const FINANCE_PERIOD_MODES = ['monthly', 'yearly', 'all'] as const;
export type FinancePeriodMode = (typeof FINANCE_PERIOD_MODES)[number];

export const FINANCE_RECAP_MODES = ['yearly', 'all'] as const;
export type FinanceRecapMode = (typeof FINANCE_RECAP_MODES)[number];

export class FinanceSummaryQueryDto {
  @IsOptional()
  @IsIn(FINANCE_PERIOD_MODES)
  mode?: FinancePeriodMode;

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

export class FinanceBudgetsQueryDto {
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

export class UpsertBudgetOverrideDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @IsMongoId({ message: 'Kategori pengeluaran tidak valid.' })
  expenseCategoryId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'Nominal budget override tidak boleh negatif.' })
  customBudgetAmount!: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class DeleteBudgetOverrideQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @IsMongoId({ message: 'Kategori pengeluaran tidak valid.' })
  expenseCategoryId!: string;
}

export class FinanceRecapQueryDto {
  @IsOptional()
  @IsIn(FINANCE_RECAP_MODES)
  mode?: FinanceRecapMode;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;
}
