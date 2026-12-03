import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type RegionDocument = HydratedDocument<Region>;

export const REGION_LEVELS = [1, 2, 3, 4, 5] as const;

/**
 * Referensi wilayah berjenjang (koleksi `regions` yang sudah ada):
 * 1 negara, 2 provinsi, 3 kota/kabupaten, 4 kecamatan, 5 kelurahan/desa.
 * Field `p_*` adalah salinan leluhur, `parent` adalah induk langsung.
 */
@Schema({ collection: 'regions' })
export class Region {
  @Prop({ required: true })
  name!: string;

  @Prop()
  type!: string;

  @Prop()
  code!: string;

  @Prop({ required: true })
  level!: number;

  @Prop({ type: Types.ObjectId })
  parent?: Types.ObjectId;

  @Prop()
  parent_name?: string;

  @Prop()
  parent_type?: string;

  @Prop({ type: Types.ObjectId })
  p_country!: Types.ObjectId;

  @Prop()
  p_country_name!: string;

  @Prop({ type: Types.ObjectId })
  p_province?: Types.ObjectId;

  @Prop()
  p_province_name?: string;

  @Prop({ type: Types.ObjectId })
  p_city?: Types.ObjectId;

  @Prop()
  p_city_name?: string;

  @Prop({ type: Types.ObjectId })
  p_district?: Types.ObjectId;

  @Prop()
  p_district_name?: string;

  @Prop({ type: Types.ObjectId })
  p_sub_district?: Types.ObjectId;

  @Prop()
  p_sub_district_name?: string;

  @Prop()
  created_at?: Date;

  @Prop()
  updated_at?: Date;
}

export const RegionSchema = SchemaFactory.createForClass(Region);

RegionSchema.index({ level: 1, parent: 1, name: 1 });
