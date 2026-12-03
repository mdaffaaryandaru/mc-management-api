import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type MenuDocument = HydratedDocument<Menu>;

@Schema({ collection: 'menus', timestamps: true })
export class Menu {
  @Prop({ required: true, unique: true, trim: true })
  key!: string;

  @Prop({ required: true, trim: true })
  title!: string;

  @Prop({ default: '', trim: true })
  subtitle!: string;

  @Prop({ required: true, trim: true })
  path!: string;

  @Prop({ default: '', trim: true })
  icon!: string;

  @Prop({ default: 'main', trim: true })
  group!: string; // 'main' | 'administrator'

  @Prop({ default: 0 })
  order!: number;

  @Prop({ default: true })
  isActive!: boolean;
}

export const MenuSchema = SchemaFactory.createForClass(Menu);
MenuSchema.index({ order: 1, isActive: 1 });
