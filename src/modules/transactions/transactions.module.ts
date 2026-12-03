import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  EventInvoice,
  EventInvoiceSchema,
} from '../events-invoices/entities/event-invoice.entity';
import {
  ExpenseCategory,
  ExpenseCategorySchema,
} from '../expense-categories/entities/expense-category.entity';
import {
  IncomeCategory,
  IncomeCategorySchema,
} from '../income-categories/entities/income-category.entity';
import { Transaction, TransactionSchema } from './entities/transaction.entity';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Transaction.name, schema: TransactionSchema },
      { name: ExpenseCategory.name, schema: ExpenseCategorySchema },
      { name: IncomeCategory.name, schema: IncomeCategorySchema },
      { name: EventInvoice.name, schema: EventInvoiceSchema },
    ]),
  ],
  controllers: [TransactionsController],
  providers: [TransactionsService],
  exports: [TransactionsService, MongooseModule],
})
export class TransactionsModule {}
