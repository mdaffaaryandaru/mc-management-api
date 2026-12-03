import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type WhatsappAuthDocument = HydratedDocument<WhatsappAuth>;

@Schema({ collection: 'whatsapp_auth_states', timestamps: true })
export class WhatsappAuth {
  @Prop({ required: true, unique: true, trim: true })
  key!: string;

  @Prop({ required: true })
  value!: string;
}

export const WhatsappAuthSchema = SchemaFactory.createForClass(WhatsappAuth);
