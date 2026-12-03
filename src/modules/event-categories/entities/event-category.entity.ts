import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type EventCategoryDocument = HydratedDocument<EventCategory>;

/** Master kategori acara (PRD §4.1). Soft delete lewat `isActive`. */
@Schema({ collection: 'event_categories', timestamps: true })
export class EventCategory {
  @Prop({ required: true, trim: true })
  name!: string;

  /** Warna label di kalender (hex, contoh `#6366f1`). */
  @Prop({ required: true, trim: true, default: '#6366f1' })
  colorCode!: string;

  @Prop({ required: true, default: 2, min: 0 })
  defaultDurationHours!: number;

  @Prop({ default: true })
  isActive!: boolean;
}

export const EventCategorySchema = SchemaFactory.createForClass(EventCategory);

EventCategorySchema.index({ name: 1 }, { unique: true });
EventCategorySchema.index({ isActive: 1, name: 1 });
