import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type MessageTemplateDocument = HydratedDocument<MessageTemplate>;

export const MESSAGE_TEMPLATE_TYPES = [
  'REMINDER_H_MINUS_1',
  'THANK_YOU_H_PLUS_1',
  'INVOICE_SEND',
] as const;
export type MessageTemplateType = (typeof MESSAGE_TEMPLATE_TYPES)[number];

/** Master template pesan WhatsApp untuk To-Do H-1/H+1 & kirim invoice (PRD §4.6). */
@Schema({ collection: 'message_templates', timestamps: true })
export class MessageTemplate {
  @Prop({
    required: true,
    type: String,
    enum: MESSAGE_TEMPLATE_TYPES,
    default: 'REMINDER_H_MINUS_1',
  })
  type!: MessageTemplateType;

  @Prop({ required: true, trim: true })
  title!: string;

  /** Isi pesan WhatsApp yang mendukung placeholder seperti {{clientName}}. */
  @Prop({ required: true, trim: true })
  content!: string;

  @Prop({ default: true })
  isActive!: boolean;
}

export const MessageTemplateSchema =
  SchemaFactory.createForClass(MessageTemplate);

MessageTemplateSchema.index({ title: 1 }, { unique: true });
MessageTemplateSchema.index({ type: 1, isActive: -1, title: 1 });
