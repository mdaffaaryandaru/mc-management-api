import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { BankAccount } from '../../bank-accounts/entities/bank-account.entity';
import { EventCategory } from '../../event-categories/entities/event-category.entity';
import { User } from '../../users/entities/user.entity';

export type EventInvoiceDocument = HydratedDocument<EventInvoice>;

export const EVENT_INVOICE_STATUSES = [
  'DRAFT',
  'UNPAID',
  'DP',
  'PAID',
  'CANCELLED',
] as const;
export type EventInvoiceStatus = (typeof EVENT_INVOICE_STATUSES)[number];

export const DISCOUNT_TYPES = ['FIXED', 'PERCENT'] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

@Schema({ _id: false })
export class AdditionalItem {
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, min: 0, default: 0 })
  price!: number;
}

export const AdditionalItemSchema =
  SchemaFactory.createForClass(AdditionalItem);

@Schema({ _id: false })
export class EstimatedMandatoryCosts {
  @Prop({ required: true, min: 0, default: 0 })
  assistFee!: number;

  @Prop({ required: true, min: 0, default: 0 })
  operationalCost!: number;
}

export const EstimatedMandatoryCostsSchema = SchemaFactory.createForClass(
  EstimatedMandatoryCosts,
);

@Schema({ _id: true })
export class PaymentLog {
  _id!: Types.ObjectId;

  @Prop({ required: true, trim: true })
  date!: string;

  @Prop({ required: true, min: 1 })
  amount!: number;

  @Prop({
    type: Types.ObjectId,
    ref: BankAccount.name,
    default: null,
  })
  bankAccountId?: Types.ObjectId | null;

  @Prop({ trim: true, default: '' })
  note!: string;
}

export const PaymentLogSchema = SchemaFactory.createForClass(PaymentLog);

@Schema({ _id: false })
export class EventTodoState {
  @Prop({ default: false })
  hMinus1Done!: boolean;

  @Prop({ default: false })
  hPlus1Done!: boolean;
}

export const EventTodoStateSchema =
  SchemaFactory.createForClass(EventTodoState);

/** Entitas gabungan Event & Invoice MC (PRD §2.1 & §3 #2). */
@Schema({ collection: 'event_invoices', timestamps: true })
export class EventInvoice {
  @Prop({ required: true, trim: true })
  invoiceNumber!: string;

  @Prop({ required: true, trim: true })
  invoiceDate!: string;

  @Prop({ required: true, trim: true })
  clientName!: string;

  @Prop({ required: true, trim: true })
  clientPhone!: string;

  @Prop({
    type: Types.ObjectId,
    ref: EventCategory.name,
    required: true,
  })
  eventCategoryId!: Types.ObjectId;

  @Prop({ required: true, trim: true })
  eventName!: string;

  @Prop({ required: true, trim: true })
  eventDate!: string;

  @Prop({ trim: true, default: '' })
  eventTime!: string;

  @Prop({ required: true, trim: true })
  venue!: string;

  @Prop({ type: String, trim: true, default: null })
  googleEventId?: string | null;

  @Prop({ trim: true, default: '' })
  mainPackageName!: string;

  @Prop({ trim: true, default: '' })
  mainPackageDescription!: string;

  @Prop({ required: true, min: 0, default: 0 })
  baseFee!: number;

  @Prop({ type: [AdditionalItemSchema], default: [] })
  additionalItems!: AdditionalItem[];

  @Prop({
    required: true,
    type: String,
    enum: DISCOUNT_TYPES,
    default: 'FIXED',
  })
  discountType!: DiscountType;

  @Prop({ required: true, min: 0, default: 0 })
  discountValue!: number;

  @Prop({ required: true, min: 0, default: 0 })
  grandTotal!: number;

  @Prop({
    type: EstimatedMandatoryCostsSchema,
    default: () => ({ assistFee: 0, operationalCost: 0 }),
  })
  estimatedMandatoryCosts!: EstimatedMandatoryCosts;

  @Prop({ type: [PaymentLogSchema], default: [] })
  paymentLogs!: PaymentLog[];

  @Prop({ required: true, min: 0, default: 0 })
  totalPaid!: number;

  @Prop({ required: true, min: 0, default: 0 })
  remainingBalance!: number;

  @Prop({
    required: true,
    type: String,
    enum: EVENT_INVOICE_STATUSES,
    default: 'UNPAID',
  })
  status!: EventInvoiceStatus;

  /** Catatan / Syarat & Ketentuan tampil di invoice klien (bisa diedit inline). */
  @Prop({ trim: true, default: '' })
  notes!: string;

  /** ID user pembuat invoice untuk membatasi visibilitas catatan internal. */
  @Prop({
    type: Types.ObjectId,
    ref: User.name,
    default: null,
  })
  createdByUserId?: Types.ObjectId | null;

  /** Catatan internal opsional yang hanya dapat dilihat oleh pembuat invoice. */
  @Prop({ trim: true, default: '' })
  internalNotes!: string;

  @Prop({
    type: EventTodoStateSchema,
    default: () => ({ hMinus1Done: false, hPlus1Done: false }),
  })
  todos!: EventTodoState;
}

export const EventInvoiceSchema = SchemaFactory.createForClass(EventInvoice);

EventInvoiceSchema.index({ invoiceNumber: 1 }, { unique: true });
EventInvoiceSchema.index({ eventDate: 1, status: 1 });
EventInvoiceSchema.index({ invoiceDate: -1 });
EventInvoiceSchema.index({ status: 1, eventDate: -1 });
EventInvoiceSchema.index({ createdByUserId: 1 });
