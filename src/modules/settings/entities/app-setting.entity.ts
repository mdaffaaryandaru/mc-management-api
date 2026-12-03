import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type AppSettingDocument = HydratedDocument<AppSetting>;

@Schema({ collection: 'app_settings', timestamps: true })
export class AppSetting {
  @Prop({ required: true, unique: true })
  key!: string;

  @Prop({ default: '#12407F' })
  loginBackground!: string;

  @Prop({ default: '#1A5CB0' })
  accent!: string;

  @Prop({
    default:
      'Direktorat Guru PAUD dan PNF - Kementerian Pendidikan Dasar dan Menengah RI',
  })
  footerText!: string;

  /** Data URL banner login (dipakai halaman login tanpa endpoint berkas). */
  @Prop({ type: String, default: null })
  loginBannerDataUrl!: string | null;

  @Prop({ type: String, default: null })
  loginBannerName!: string | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  updatedBy!: Types.ObjectId | null;
}

export const AppSettingSchema = SchemaFactory.createForClass(AppSetting);
