import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  EXPENSE_BUDGET_TYPES,
  type ExpenseBudgetType,
} from '../entities/expense-category.entity';

const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export class CreateExpenseCategoryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  icon?: string;

  @IsOptional()
  @IsString()
  @Matches(HEX_COLOR, { message: 'colorCode harus format hex, contoh #e11d48' })
  colorCode?: string;

  @IsOptional()
  @IsBoolean()
  isMandatoryEventCost?: boolean;

  @IsOptional()
  @IsIn(EXPENSE_BUDGET_TYPES)
  budgetType?: ExpenseBudgetType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  defaultBudgetValue?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateExpenseCategoryDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  icon?: string;

  @IsOptional()
  @IsString()
  @Matches(HEX_COLOR, { message: 'colorCode harus format hex, contoh #e11d48' })
  colorCode?: string;

  @IsOptional()
  @IsBoolean()
  isMandatoryEventCost?: boolean;

  @IsOptional()
  @IsIn(EXPENSE_BUDGET_TYPES)
  budgetType?: ExpenseBudgetType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  defaultBudgetValue?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class QueryExpenseCategoryDto {
  @IsOptional()
  @IsIn(EXPENSE_BUDGET_TYPES)
  budgetType?: ExpenseBudgetType;

  @IsOptional()
  @IsIn(['true', 'false'])
  activeOnly?: 'true' | 'false';

  @IsOptional()
  @IsIn(['true', 'false'])
  mandatoryOnly?: 'true' | 'false';
}
