import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type AuditLogDocument = HydratedDocument<AuditLog>;

@Schema({ collection: 'audit_logs', timestamps: { createdAt: 'at', updatedAt: false } })
export class AuditLog {
  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  userId!: Types.ObjectId | null;

  @Prop({ default: 'Anonim' })
  userName!: string;

  @Prop({ required: true })
  action!: string;

  @Prop({ default: 'Sistem' })
  module!: string;

  @Prop({ default: '' })
  detail!: string;

  @Prop({ default: '' })
  ip!: string;

  @Prop({ default: '' })
  userAgent!: string;

  at!: Date;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
