import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type IncomeCategoryDocument = HydratedDocument<IncomeCategory>;

/** Master kategori pemasukan (PRD §4.3). Soft delete lewat `isActive`. */
@Schema({ collection: 'income_categories', timestamps: true })
export class IncomeCategory {
  @Prop({ required: true, trim: true })
  name!: string;

  /** Warna label kategori pemasukan (hex, contoh `#0284c7`). */
  @Prop({ required: true, trim: true, default: '#0284c7' })
  colorCode!: string;

  /** Kategori bawaan sistem (khusus MC) yang terkunci untuk integrasi Invoice. */
  @Prop({ default: false })
  isSystemDefault!: boolean;

  @Prop({ default: true })
  isActive!: boolean;
}

export const IncomeCategorySchema =
  SchemaFactory.createForClass(IncomeCategory);

IncomeCategorySchema.index({ name: 1 }, { unique: true });
IncomeCategorySchema.index({ isSystemDefault: -1, isActive: -1, name: 1 });
