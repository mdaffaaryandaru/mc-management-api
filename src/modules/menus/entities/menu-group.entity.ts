import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type MenuGroupDocument = HydratedDocument<MenuGroup>;

@Schema({ collection: 'menu_groups', timestamps: true })
export class MenuGroup {
  @Prop({ required: true, unique: true, trim: true, lowercase: true })
  key!: string;

  @Prop({ required: true, trim: true })
  title!: string;

  @Prop({ default: 50 })
  order!: number;
}

export const MenuGroupSchema = SchemaFactory.createForClass(MenuGroup);
