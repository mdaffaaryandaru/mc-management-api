import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  BankAccount,
  BankAccountSchema,
} from '../bank-accounts/entities/bank-account.entity';
import {
  EventCategory,
  EventCategorySchema,
} from '../event-categories/entities/event-category.entity';
import { GoogleCalendarModule } from '../google-calendar/google-calendar.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import {
  EventInvoice,
  EventInvoiceSchema,
} from './entities/event-invoice.entity';
import { EventsInvoicesController } from './events-invoices.controller';
import { EventsInvoicesService } from './events-invoices.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: EventInvoice.name, schema: EventInvoiceSchema },
      { name: EventCategory.name, schema: EventCategorySchema },
      { name: BankAccount.name, schema: BankAccountSchema },
    ]),
    WhatsappModule,
    GoogleCalendarModule,
  ],
  controllers: [EventsInvoicesController],
  providers: [EventsInvoicesService],
  exports: [EventsInvoicesService, MongooseModule],
})
export class EventsInvoicesModule {}
