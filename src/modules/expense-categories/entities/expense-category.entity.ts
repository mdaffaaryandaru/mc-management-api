import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ExpenseCategoryDocument = HydratedDocument<ExpenseCategory>;

export const EXPENSE_BUDGET_TYPES = [
  'FIXED',
  'PER_EVENT',
  'PERCENTAGE',
  'NONE',
] as const;
export type ExpenseBudgetType = (typeof EXPENSE_BUDGET_TYPES)[number];

/** Master kategori pengeluaran & aturan Hybrid Budgeting (PRD §4.4). */
@Schema({ collection: 'expense_categories', timestamps: true })
export class ExpenseCategory {
  @Prop({ required: true, trim: true })
  name!: string;

  /** Nama icon Lucide (format kebab-case, contoh `wallet`, `car`, `users`). */
  @Prop({ required: true, trim: true, default: 'wallet' })
  icon!: string;

  /** Warna label kategori pada grafik/diagram (hex, contoh `#e11d48`). */
  @Prop({ required: true, trim: true, default: '#e11d48' })
  colorCode!: string;

  /** Jika true, dihitung sebagai pengurang pada Proyeksi Pemasukan Umum. */
  @Prop({ default: false })
  isMandatoryEventCost!: boolean;

  @Prop({
    required: true,
    type: String,
    enum: EXPENSE_BUDGET_TYPES,
    default: 'NONE',
  })
  budgetType!: ExpenseBudgetType;

  /** Nominal Rp untuk FIXED/PER_EVENT, atau angka persentase (0-100) untuk PERCENTAGE. */
  @Prop({ required: true, default: 0, min: 0 })
  defaultBudgetValue!: number;

  @Prop({ default: true })
  isActive!: boolean;
}

export const ExpenseCategorySchema =
  SchemaFactory.createForClass(ExpenseCategory);

ExpenseCategorySchema.index({ name: 1 }, { unique: true });
ExpenseCategorySchema.index({ isActive: -1, budgetType: 1, name: 1 });
