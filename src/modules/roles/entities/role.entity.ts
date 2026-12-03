import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type RoleDocument = HydratedDocument<Role>;

@Schema({ collection: 'roles', timestamps: true })
export class Role {
  @Prop({ required: true, unique: true, trim: true, lowercase: true })
  key!: string;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ default: '', trim: true })
  description!: string;

  @Prop({ type: [String], default: [] })
  permissions!: string[];

  @Prop({ default: false })
  isSystem!: boolean;

  /** Penanda migrasi satu kali: permission role sudah disinkronkan ke kunci menu. */
  @Prop({ default: false })
  menusSynced!: boolean;
}

export const RoleSchema = SchemaFactory.createForClass(Role);
