import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type BankAccountDocument = HydratedDocument<BankAccount>;

/** Master rekening bank penerima pembayaran (PRD §4.5). Soft delete lewat `isActive`. */
@Schema({ collection: 'bank_accounts', timestamps: true })
export class BankAccount {
  @Prop({ required: true, trim: true })
  bankName!: string;

  @Prop({ required: true, trim: true })
  accountNumber!: string;

  @Prop({ required: true, trim: true })
  accountHolderName!: string;

  /** Default rekening yang ditampilkan di PDF Invoice. */
  @Prop({ default: false })
  isPrimary!: boolean;

  @Prop({ default: true })
  isActive!: boolean;
}

export const BankAccountSchema = SchemaFactory.createForClass(BankAccount);

BankAccountSchema.index({ bankName: 1, accountNumber: 1 }, { unique: true });
BankAccountSchema.index({ isPrimary: -1, isActive: -1, bankName: 1 });
