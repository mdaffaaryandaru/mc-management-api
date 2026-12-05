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
  ExpenseCategory,
  ExpenseCategorySchema,
} from '../expense-categories/entities/expense-category.entity';
import { FinanceModule } from '../finance/finance.module';
import { GoogleCalendarModule } from '../google-calendar/google-calendar.module';
import {
  IncomeCategory,
  IncomeCategorySchema,
} from '../income-categories/entities/income-category.entity';
import {
  MessageTemplate,
  MessageTemplateSchema,
} from '../message-templates/entities/message-template.entity';
import {
  Transaction,
  TransactionSchema,
} from '../transactions/entities/transaction.entity';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { ManualTodo, ManualTodoSchema } from './entities/manual-todo.entity';

@Module({
  imports: [
    FinanceModule,
    GoogleCalendarModule,
    MongooseModule.forFeature([
      { name: EventInvoice.name, schema: EventInvoiceSchema },
      { name: Transaction.name, schema: TransactionSchema },
      { name: EventCategory.name, schema: EventCategorySchema },
      { name: ExpenseCategory.name, schema: ExpenseCategorySchema },
      { name: IncomeCategory.name, schema: IncomeCategorySchema },
      { name: MessageTemplate.name, schema: MessageTemplateSchema },
      { name: ManualTodo.name, schema: ManualTodoSchema },
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
