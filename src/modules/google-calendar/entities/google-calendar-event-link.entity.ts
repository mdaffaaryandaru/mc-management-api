import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { EventInvoice } from '../../events-invoices/entities/event-invoice.entity';
import { User } from '../../users/entities/user.entity';

export type GoogleCalendarEventLinkDocument =
  HydratedDocument<GoogleCalendarEventLink>;

@Schema({ collection: 'google_calendar_event_links', timestamps: true })
export class GoogleCalendarEventLink {
  @Prop({
    type: Types.ObjectId,
    ref: EventInvoice.name,
    required: true,
  })
  eventInvoiceId!: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: User.name,
    required: true,
  })
  userId!: Types.ObjectId;

  @Prop({ required: true, trim: true, default: 'primary' })
  calendarId!: string;

  @Prop({ required: true, trim: true })
  googleEventId!: string;
}

export const GoogleCalendarEventLinkSchema = SchemaFactory.createForClass(
  GoogleCalendarEventLink,
);

GoogleCalendarEventLinkSchema.index(
  { eventInvoiceId: 1, userId: 1 },
  { unique: true },
);
GoogleCalendarEventLinkSchema.index({ userId: 1, googleEventId: 1 });
