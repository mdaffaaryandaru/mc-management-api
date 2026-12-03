import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateBankAccountDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  bankName!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(40)
  accountNumber!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  accountHolderName!: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateBankAccountDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  bankName?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  accountNumber?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  accountHolderName?: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class QueryBankAccountDto {
  @IsOptional()
  @IsIn(['true', 'false'])
  activeOnly?: 'true' | 'false';

  @IsOptional()
  @IsIn(['true', 'false'])
  primaryOnly?: 'true' | 'false';
}
