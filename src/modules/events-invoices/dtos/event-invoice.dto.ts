import { Type } from 'class-transformer';
import {
  IsArray,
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
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  DISCOUNT_TYPES,
  EVENT_INVOICE_STATUSES,
  type DiscountType,
  type EventInvoiceStatus,
} from '../entities/event-invoice.entity';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class AdditionalItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price!: number;
}

export class EstimatedMandatoryCostsDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  assistFee?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  operationalCost?: number;
}

export class PaymentLogDto {
  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'Tanggal pembayaran harus berformat YYYY-MM-DD.',
  })
  date!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  amount!: number;

  @IsOptional()
  @IsMongoId()
  bankAccountId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class CreateEventInvoiceDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  invoiceNumber?: string;

  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'Tanggal invoice harus berformat YYYY-MM-DD.',
  })
  invoiceDate!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  clientName!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(30)
  clientPhone!: string;

  @IsMongoId()
  eventCategoryId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  eventName!: string;

  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'Tanggal acara harus berformat YYYY-MM-DD.',
  })
  eventDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  eventTime?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  venue!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  mainPackageName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  mainPackageDescription?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  baseFee!: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AdditionalItemDto)
  additionalItems?: AdditionalItemDto[];

  @IsOptional()
  @IsIn(DISCOUNT_TYPES)
  discountType?: DiscountType;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountValue?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => EstimatedMandatoryCostsDto)
  estimatedMandatoryCosts?: EstimatedMandatoryCostsDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PaymentLogDto)
  paymentLogs?: PaymentLogDto[];

  @IsOptional()
  @IsIn(EVENT_INVOICE_STATUSES)
  status?: EventInvoiceStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  internalNotes?: string;
}

export class UpdateEventInvoiceDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  invoiceNumber?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'Tanggal invoice harus berformat YYYY-MM-DD.',
  })
  invoiceDate?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  clientName?: string;

  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(30)
  clientPhone?: string;

  @IsOptional()
  @IsMongoId()
  eventCategoryId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  eventName?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'Tanggal acara harus berformat YYYY-MM-DD.',
  })
  eventDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  eventTime?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  venue?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  mainPackageName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  mainPackageDescription?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  baseFee?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AdditionalItemDto)
  additionalItems?: AdditionalItemDto[];

  @IsOptional()
  @IsIn(DISCOUNT_TYPES)
  discountType?: DiscountType;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountValue?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => EstimatedMandatoryCostsDto)
  estimatedMandatoryCosts?: EstimatedMandatoryCostsDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PaymentLogDto)
  paymentLogs?: PaymentLogDto[];

  @IsOptional()
  @IsIn(EVENT_INVOICE_STATUSES)
  status?: EventInvoiceStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  internalNotes?: string;
}

export class AddPaymentLogDto extends PaymentLogDto {}

export class SendInvoiceWhatsappDto {
  @IsOptional()
  @IsString()
  @MinLength(6, { message: 'Nomor WhatsApp tujuan minimal 6 digit.' })
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  message?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  filename?: string;
}

export class QueryEventInvoiceDto {
  @IsOptional()
  @IsIn(EVENT_INVOICE_STATUSES)
  status?: EventInvoiceStatus;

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
  @IsMongoId()
  eventCategoryId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class NextInvoiceNumberQueryDto {
  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'Tanggal acuan harus berformat YYYY-MM-DD.',
  })
  invoiceDate?: string;
}
