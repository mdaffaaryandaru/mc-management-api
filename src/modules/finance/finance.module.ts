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
import {
  Transaction,
  TransactionSchema,
} from '../transactions/entities/transaction.entity';
import {
  BudgetOverride,
  BudgetOverrideSchema,
} from './entities/budget-override.entity';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: BudgetOverride.name, schema: BudgetOverrideSchema },
      { name: EventInvoice.name, schema: EventInvoiceSchema },
      { name: Transaction.name, schema: TransactionSchema },
      { name: ExpenseCategory.name, schema: ExpenseCategorySchema },
      { name: IncomeCategory.name, schema: IncomeCategorySchema },
    ]),
  ],
  controllers: [FinanceController],
  providers: [FinanceService],
  exports: [FinanceService],
})
export class FinanceModule {}
