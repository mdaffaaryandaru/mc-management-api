import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { EventCategory } from '../../event-categories/entities/event-category.entity';

export type ServiceCatalogDocument = HydratedDocument<ServiceCatalog>;

export const SERVICE_CATALOG_TYPES = ['MAIN_PACKAGE', 'ADDITIONAL'] as const;
export type ServiceCatalogType = (typeof SERVICE_CATALOG_TYPES)[number];

/** Master paket utama & additional layanan MC (PRD §4.2). Soft delete lewat `isActive`. */
@Schema({ collection: 'service_catalogs', timestamps: true })
export class ServiceCatalog {
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({
    required: true,
    type: String,
    enum: SERVICE_CATALOG_TYPES,
    default: 'MAIN_PACKAGE',
  })
  type!: ServiceCatalogType;

  /** Relasi opsional ke Master Kategori Acara (khusus MAIN_PACKAGE) untuk auto-fill di form Invoice. */
  @Prop({
    type: Types.ObjectId,
    ref: EventCategory.name,
    default: null,
  })
  eventCategoryId?: Types.ObjectId | null;

  @Prop({ required: true, default: 0, min: 0 })
  defaultPrice!: number;

  @Prop({ trim: true, default: '' })
  description!: string;

  @Prop({ default: true })
  isActive!: boolean;
}

export const ServiceCatalogSchema =
  SchemaFactory.createForClass(ServiceCatalog);

ServiceCatalogSchema.index({ name: 1 }, { unique: true });
ServiceCatalogSchema.index({ type: 1, isActive: 1, name: 1 });
ServiceCatalogSchema.index({ eventCategoryId: 1 });
