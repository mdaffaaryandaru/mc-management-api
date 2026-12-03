import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ExpenseCategory } from '../../expense-categories/entities/expense-category.entity';

export type BudgetOverrideDocument = HydratedDocument<BudgetOverride>;

/** Penyesuaian nominal budget bulanan khusus untuk kategori FIXED (PRD §3.5 #3). */
@Schema({ collection: 'budget_overrides', timestamps: true })
export class BudgetOverride {
  @Prop({ required: true, min: 1, max: 12 })
  month!: number;

  @Prop({ required: true, min: 2000, max: 2100 })
  year!: number;

  @Prop({
    type: Types.ObjectId,
    ref: ExpenseCategory.name,
    required: true,
  })
  expenseCategoryId!: Types.ObjectId;

  @Prop({ required: true, min: 0 })
  customBudgetAmount!: number;

  @Prop({ trim: true, default: '' })
  note!: string;
}

export const BudgetOverrideSchema =
  SchemaFactory.createForClass(BudgetOverride);

BudgetOverrideSchema.index(
  { year: 1, month: 1, expenseCategoryId: 1 },
  { unique: true },
);
