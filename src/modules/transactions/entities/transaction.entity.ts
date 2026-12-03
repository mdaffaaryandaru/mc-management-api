import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { EventInvoice } from '../../events-invoices/entities/event-invoice.entity';

export type TransactionDocument = HydratedDocument<Transaction>;

export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** Transaksi keuangan: Pemasukan manual (Non-MC/Lainnya) & semua Pengeluaran (PRD §3 #3). */
@Schema({ collection: 'transactions', timestamps: true })
export class Transaction {
  @Prop({
    required: true,
    type: String,
    enum: TRANSACTION_TYPES,
  })
  type!: TransactionType;

  /** Format YYYY-MM-DD (zona waktu Asia/Jakarta). */
  @Prop({ required: true, trim: true })
  date!: string;

  @Prop({ required: true, min: 1 })
  amount!: number;

  /** Referensi ke `income_categories` (INCOME) atau `expense_categories` (EXPENSE). */
  @Prop({ type: Types.ObjectId, required: true })
  categoryId!: Types.ObjectId;

  /** Opsional: tautan ke Event/Invoice (hanya untuk pengeluaran terkait event). */
  @Prop({
    type: Types.ObjectId,
    ref: EventInvoice.name,
    default: null,
  })
  eventInvoiceId?: Types.ObjectId | null;

  @Prop({ trim: true, default: '' })
  description!: string;
}

export const TransactionSchema = SchemaFactory.createForClass(Transaction);

TransactionSchema.index({ type: 1, date: -1 });
TransactionSchema.index({ date: -1, _id: -1 });
TransactionSchema.index({ categoryId: 1, date: -1 });
TransactionSchema.index({ eventInvoiceId: 1 });
