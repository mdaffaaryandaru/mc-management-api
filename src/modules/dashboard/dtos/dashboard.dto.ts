import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export const DASHBOARD_TODO_TYPES = ['H_MINUS_1', 'H_PLUS_1'] as const;
export type DashboardTodoType = (typeof DASHBOARD_TODO_TYPES)[number];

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
