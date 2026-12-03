import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  EventCategory,
  EventCategorySchema,
} from '../event-categories/entities/event-category.entity';
import {
  EventInvoice,
  EventInvoiceSchema,
} from '../events-invoices/entities/event-invoice.entity';
import {
  GoogleCalendarConnection,
  GoogleCalendarConnectionSchema,
} from './entities/google-calendar-connection.entity';
import {
  GoogleCalendarEventLink,
  GoogleCalendarEventLinkSchema,
} from './entities/google-calendar-event-link.entity';
import { GoogleCalendarController } from './google-calendar.controller';
import { GoogleCalendarService } from './google-calendar.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: GoogleCalendarConnection.name,
        schema: GoogleCalendarConnectionSchema,
      },
      {
        name: GoogleCalendarEventLink.name,
        schema: GoogleCalendarEventLinkSchema,
      },
      {
        name: EventInvoice.name,
        schema: EventInvoiceSchema,
      },
      {
        name: EventCategory.name,
        schema: EventCategorySchema,
      },
    ]),
  ],
  controllers: [GoogleCalendarController],
  providers: [GoogleCalendarService],
  exports: [GoogleCalendarService],
})
export class GoogleCalendarModule {}
