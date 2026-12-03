import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  EventInvoice,
  EventInvoiceDocument,
} from '../events-invoices/entities/event-invoice.entity';
import {
  ExpenseBudgetType,
  ExpenseCategory,
  ExpenseCategoryDocument,
} from '../expense-categories/entities/expense-category.entity';
import {
  IncomeCategory,
  IncomeCategoryDocument,
} from '../income-categories/entities/income-category.entity';
import {
  Transaction,
  TransactionDocument,
} from '../transactions/entities/transaction.entity';
import {
  DeleteBudgetOverrideQueryDto,
  FinanceBudgetsQueryDto,
  FinancePeriodMode,
  FinanceRecapMode,
  FinanceRecapQueryDto,
  FinanceSummaryQueryDto,
  UpsertBudgetOverrideDto,
} from './dtos/finance.dto';
import {
  BudgetOverride,
  BudgetOverrideDocument,
} from './entities/budget-override.entity';

export type BudgetHealthStatus =
  'NO_BUDGET' | 'SAFE' | 'WARNING' | 'OVERBUDGET';

export interface MonthlyTrendPoint {
  month: number;
  mcIncome: number;
  manualIncome: number;
  totalIncome: number;
  totalExpense: number;
  netCashFlow: number;
  eventCount: number;
}

export interface FinanceSummaryResponse {
  mode: FinancePeriodMode;
  month: number | null;
  year: number | null;
  activeEventCount: number;
  grossProjection: number;
  netEventProjection: number;
  mcIncome: number;
  manualIncome: number;
  actualCashInflow: number;
  totalExpense: number;
  actualNetCashFlow: number;
  transactionCount: number;
  availableYears: number[];
  monthlySeries: MonthlyTrendPoint[];
}

export interface CategoryBudgetRow {
  categoryId: string;
  name: string;
  icon: string;
  colorCode: string;
  isMandatoryEventCost: boolean;
  isActive: boolean;
  budgetType: ExpenseBudgetType;
  defaultBudgetValue: number;
  calculatedBudget: number;
  effectiveBudget: number;
  isOverridden: boolean;
  overrideAmount: number | null;
  overrideNote: string;
  canOverride: boolean;
  actualAmount: number;
  transactionCount: number;
  remainingAmount: number;
  utilizationPercent: number | null;
  healthStatus: BudgetHealthStatus;
  formulaText: string;
}

export interface FinanceBudgetsResponse {
  month: number;
  year: number;
  activeEventCount: number;
  actualCashInflow: number;
  totalAllocatedBudget: number;
  totalActualExpense: number;
  totalBudgetedExpense: number;
  remainingTotalBudget: number;
  items: CategoryBudgetRow[];
}

export interface CategoryRecapItem {
  categoryId: string;
  name: string;
  icon?: string;
  colorCode: string;
  budgetType?: ExpenseBudgetType;
  isSystemDefault?: boolean;
  isActive: boolean;
  totalAmount: number;
  transactionCount: number;
  percentageOfTotal: number;
  averagePerMonth: number;
  monthlyAmounts: number[];
}

export interface FinanceRecapResponse {
  mode: FinanceRecapMode;
  year: number | null;
  totalExpense: number;
  totalIncome: number;
  availableYears: number[];
  expenseCategories: CategoryRecapItem[];
  incomeCategories: CategoryRecapItem[];
}

function jakartaNowMonthYear(): { month: number; year: number } {
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
  const [year, month] = formatted.split('-').map(Number);
  return { month, year };
}

function formatRupiahPlain(amount: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Math.round(amount))}`;
}

function formatMonthPrefix(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}-`;
}

function matchesDatePeriod(
  isoDate: string | undefined,
  mode: FinancePeriodMode,
  year: number | null,
  month: number | null,
): boolean {
  if (!isoDate) return false;
  if (mode === 'all') return true;
  if (mode === 'yearly' && year !== null) {
    return isoDate.startsWith(`${year}-`);
  }
  if (mode === 'monthly' && year !== null && month !== null) {
    return isoDate.startsWith(formatMonthPrefix(year, month));
  }
  return false;
}

function extractMonthIndex(isoDate: string | undefined, year: number): number {
  if (!isoDate || !isoDate.startsWith(`${year}-`)) return -1;
  const parts = isoDate.split('-');
  const m = Number(parts[1]);
  return Number.isInteger(m) && m >= 1 && m <= 12 ? m - 1 : -1;
}

function extractYear(isoDate: string | undefined): number | null {
  if (!isoDate || isoDate.length < 4) return null;
  const y = Number(isoDate.slice(0, 4));
  return Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : null;
}

@Injectable()
export class FinanceService {
  constructor(
    @InjectModel(EventInvoice.name)
    private readonly eventInvoiceModel: Model<EventInvoiceDocument>,
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    @InjectModel(BudgetOverride.name)
    private readonly budgetOverrideModel: Model<BudgetOverrideDocument>,
    @InjectModel(ExpenseCategory.name)
    private readonly expenseCategoryModel: Model<ExpenseCategoryDocument>,
    @InjectModel(IncomeCategory.name)
    private readonly incomeCategoryModel: Model<IncomeCategoryDocument>,
  ) {}

  async getSummary(
    query?: FinanceSummaryQueryDto,
  ): Promise<FinanceSummaryResponse> {
    const now = jakartaNowMonthYear();
    const mode: FinancePeriodMode = query?.mode ?? 'monthly';
    const year = mode === 'all' ? null : (query?.year ?? now.year);
    const month = mode === 'monthly' ? (query?.month ?? now.month) : null;

    const [invoices, transactions] = await Promise.all([
      this.eventInvoiceModel
        .find({ status: { $nin: ['CANCELLED', 'DRAFT'] } })
        .select({
          eventDate: 1,
          grandTotal: 1,
          estimatedMandatoryCosts: 1,
          paymentLogs: 1,
        })
        .lean(),
      this.transactionModel
        .find()
        .select({ type: 1, date: 1, amount: 1 })
        .lean(),
    ]);

    const availableYears = this.collectAvailableYears(
      invoices,
      transactions,
      now.year,
    );

    let activeEventCount = 0;
    let grossProjection = 0;
    let netEventProjection = 0;
    let mcIncome = 0;
    let manualIncome = 0;
    let totalExpense = 0;
    let transactionCount = 0;

    const monthlySeries: MonthlyTrendPoint[] =
      mode === 'yearly' && year !== null
        ? Array.from({ length: 12 }, (_, idx) => ({
            month: idx + 1,
            mcIncome: 0,
            manualIncome: 0,
            totalIncome: 0,
            totalExpense: 0,
            netCashFlow: 0,
            eventCount: 0,
          }))
        : [];

    for (const inv of invoices) {
      if (matchesDatePeriod(inv.eventDate, mode, year, month)) {
        activeEventCount += 1;
        const grandTotal = Math.max(0, Math.round(inv.grandTotal || 0));
        const mandatory =
          Math.max(0, Math.round(inv.estimatedMandatoryCosts?.assistFee || 0)) +
          Math.max(
            0,
            Math.round(inv.estimatedMandatoryCosts?.operationalCost || 0),
          );
        grossProjection += grandTotal;
        netEventProjection += grandTotal - mandatory;

        if (mode === 'yearly' && year !== null) {
          const idx = extractMonthIndex(inv.eventDate, year);
          if (idx >= 0) {
            monthlySeries[idx].eventCount += 1;
          }
        }
      }

      for (const log of inv.paymentLogs ?? []) {
        if (matchesDatePeriod(log.date, mode, year, month)) {
          const amt = Math.max(0, Math.round(log.amount || 0));
          mcIncome += amt;
          if (mode === 'yearly' && year !== null) {
            const idx = extractMonthIndex(log.date, year);
            if (idx >= 0) {
              monthlySeries[idx].mcIncome += amt;
            }
          }
        }
      }
    }

    for (const tx of transactions) {
      if (!matchesDatePeriod(tx.date, mode, year, month)) continue;
      transactionCount += 1;
      const amt = Math.max(0, Math.round(tx.amount || 0));
      if (tx.type === 'INCOME') {
        manualIncome += amt;
        if (mode === 'yearly' && year !== null) {
          const idx = extractMonthIndex(tx.date, year);
          if (idx >= 0) {
            monthlySeries[idx].manualIncome += amt;
          }
        }
      } else {
        totalExpense += amt;
        if (mode === 'yearly' && year !== null) {
          const idx = extractMonthIndex(tx.date, year);
          if (idx >= 0) {
            monthlySeries[idx].totalExpense += amt;
          }
        }
      }
    }

    for (const point of monthlySeries) {
      point.totalIncome = point.mcIncome + point.manualIncome;
      point.netCashFlow = point.totalIncome - point.totalExpense;
    }

    const actualCashInflow = mcIncome + manualIncome;
    const actualNetCashFlow = actualCashInflow - totalExpense;

    return {
      mode,
      month,
      year,
      activeEventCount,
      grossProjection,
      netEventProjection,
      mcIncome,
      manualIncome,
      actualCashInflow,
      totalExpense,
      actualNetCashFlow,
      transactionCount,
      availableYears,
      monthlySeries,
    };
  }

  async getMonthlyBudgets(
    query?: FinanceBudgetsQueryDto,
  ): Promise<FinanceBudgetsResponse> {
    const now = jakartaNowMonthYear();
    const year = query?.year ?? now.year;
    const month = query?.month ?? now.month;
    const prefix = formatMonthPrefix(year, month);

    const [invoices, monthTransactions, overrides, allExpenseCategories] =
      await Promise.all([
        this.eventInvoiceModel
          .find({ status: { $nin: ['CANCELLED', 'DRAFT'] } })
          .select({ eventDate: 1, paymentLogs: 1 })
          .lean(),
        this.transactionModel
          .find({ date: { $regex: `^${prefix}` } })
          .select({ type: 1, amount: 1, categoryId: 1 })
          .lean(),
        this.budgetOverrideModel.find({ year, month }).lean(),
        this.expenseCategoryModel
          .find()
          .sort({ isActive: -1, isMandatoryEventCost: -1, name: 1 })
          .lean(),
      ]);

    let activeEventCount = 0;
    let mcIncome = 0;
    for (const inv of invoices) {
      if (inv.eventDate?.startsWith(prefix)) {
        activeEventCount += 1;
      }
      for (const log of inv.paymentLogs ?? []) {
        if (log.date?.startsWith(prefix)) {
          mcIncome += Math.max(0, Math.round(log.amount || 0));
        }
      }
    }

    let manualIncome = 0;
    let totalActualExpense = 0;
    const actualByCategory = new Map<
      string,
      { amount: number; count: number }
    >();

    for (const tx of monthTransactions) {
      const amt = Math.max(0, Math.round(tx.amount || 0));
      if (tx.type === 'INCOME') {
        manualIncome += amt;
      } else {
        totalActualExpense += amt;
        const catId = tx.categoryId.toString();
        const prev = actualByCategory.get(catId) ?? { amount: 0, count: 0 };
        actualByCategory.set(catId, {
          amount: prev.amount + amt,
          count: prev.count + 1,
        });
      }
    }

    const actualCashInflow = mcIncome + manualIncome;

    const overrideMap = new Map(
      overrides.map((o) => [o.expenseCategoryId.toString(), o]),
    );

    const relevantCategories = allExpenseCategories.filter((cat) => {
      const id = cat._id.toString();
      return cat.isActive || actualByCategory.has(id) || overrideMap.has(id);
    });

    let totalAllocatedBudget = 0;
    let totalBudgetedExpense = 0;

    const items: CategoryBudgetRow[] = relevantCategories.map((cat) => {
      const categoryId = cat._id.toString();
      const budgetType = cat.budgetType;
      const defaultBudgetValue = Number(cat.defaultBudgetValue || 0);
      const actual = actualByCategory.get(categoryId) ?? {
        amount: 0,
        count: 0,
      };

      let calculatedBudget = 0;
      let formulaText = 'Tanpa batas budget';

      if (budgetType === 'PER_EVENT') {
        calculatedBudget = Math.round(activeEventCount * defaultBudgetValue);
        formulaText = `${activeEventCount} event × ${formatRupiahPlain(defaultBudgetValue)}`;
      } else if (budgetType === 'PERCENTAGE') {
        calculatedBudget = Math.round(
          (defaultBudgetValue / 100) * actualCashInflow,
        );
        formulaText = `${defaultBudgetValue}% × ${formatRupiahPlain(actualCashInflow)}`;
      } else if (budgetType === 'FIXED') {
        calculatedBudget = Math.round(defaultBudgetValue);
        formulaText = `Fixed bulanan (${formatRupiahPlain(defaultBudgetValue)})`;
      }

      const override =
        budgetType === 'FIXED' ? overrideMap.get(categoryId) : undefined;
      const isOverridden = Boolean(override);
      const overrideAmount = override
        ? Math.round(override.customBudgetAmount)
        : null;
      const effectiveBudget =
        isOverridden && overrideAmount !== null
          ? overrideAmount
          : calculatedBudget;

      if (isOverridden && overrideAmount !== null) {
        formulaText = `Override bulan ini (default ${formatRupiahPlain(calculatedBudget)})`;
      }

      const hasBudgetRule = budgetType !== 'NONE';
      let utilizationPercent: number | null = null;
      let healthStatus: BudgetHealthStatus = 'NO_BUDGET';

      if (hasBudgetRule) {
        if (effectiveBudget > 0) {
          utilizationPercent =
            Math.round((actual.amount / effectiveBudget) * 1000) / 10;
        } else {
          utilizationPercent = actual.amount > 0 ? 100 : 0;
        }

        if (actual.amount > effectiveBudget) {
          healthStatus = 'OVERBUDGET';
        } else if (utilizationPercent >= 80) {
          healthStatus = 'WARNING';
        } else {
          healthStatus = 'SAFE';
        }

        totalAllocatedBudget += effectiveBudget;
        totalBudgetedExpense += actual.amount;
      }

      const remainingAmount = hasBudgetRule
        ? effectiveBudget - actual.amount
        : 0;

      return {
        categoryId,
        name: cat.name,
        icon: cat.icon,
        colorCode: cat.colorCode,
        isMandatoryEventCost: cat.isMandatoryEventCost,
        isActive: cat.isActive,
        budgetType,
        defaultBudgetValue,
        calculatedBudget,
        effectiveBudget,
        isOverridden,
        overrideAmount,
        overrideNote: override?.note ?? '',
        canOverride: budgetType === 'FIXED',
        actualAmount: actual.amount,
        transactionCount: actual.count,
        remainingAmount,
        utilizationPercent,
        healthStatus,
        formulaText,
      };
    });

    return {
      month,
      year,
      activeEventCount,
      actualCashInflow,
      totalAllocatedBudget,
      totalActualExpense,
      totalBudgetedExpense,
      remainingTotalBudget: totalAllocatedBudget - totalBudgetedExpense,
      items,
    };
  }

  async upsertBudgetOverride(dto: UpsertBudgetOverrideDto) {
    if (!Types.ObjectId.isValid(dto.expenseCategoryId)) {
      throw new BadRequestException('Kategori pengeluaran tidak valid.');
    }

    const category = await this.expenseCategoryModel
      .findById(dto.expenseCategoryId)
      .lean();
    if (!category) {
      throw new NotFoundException('Kategori pengeluaran tidak ditemukan.');
    }
    if (category.budgetType !== 'FIXED') {
      throw new BadRequestException(
        'Override bulanan hanya berlaku untuk kategori dengan aturan Fixed Bulanan.',
      );
    }

    const customBudgetAmount = Math.round(Number(dto.customBudgetAmount));
    if (!Number.isFinite(customBudgetAmount) || customBudgetAmount < 0) {
      throw new BadRequestException(
        'Nominal budget override tidak boleh negatif.',
      );
    }

    const saved = await this.budgetOverrideModel.findOneAndUpdate(
      {
        year: dto.year,
        month: dto.month,
        expenseCategoryId: new Types.ObjectId(dto.expenseCategoryId),
      },
      {
        $set: {
          customBudgetAmount,
          note: dto.note?.trim() ?? '',
        },
      },
      { upsert: true, returnDocument: 'after' },
    );

    return {
      id: saved._id.toString(),
      month: saved.month,
      year: saved.year,
      expenseCategoryId: saved.expenseCategoryId.toString(),
      customBudgetAmount: saved.customBudgetAmount,
      note: saved.note,
    };
  }

  async removeBudgetOverride(query: DeleteBudgetOverrideQueryDto) {
    if (!Types.ObjectId.isValid(query.expenseCategoryId)) {
      throw new BadRequestException('Kategori pengeluaran tidak valid.');
    }

    await this.budgetOverrideModel.deleteOne({
      year: query.year,
      month: query.month,
      expenseCategoryId: new Types.ObjectId(query.expenseCategoryId),
    });

    return { success: true };
  }

  async getCategoryRecap(
    query?: FinanceRecapQueryDto,
  ): Promise<FinanceRecapResponse> {
    const now = jakartaNowMonthYear();
    const mode: FinanceRecapMode = query?.mode ?? 'yearly';
    const year = mode === 'all' ? null : (query?.year ?? now.year);

    const [invoices, transactions, expenseCategories, incomeCategories] =
      await Promise.all([
        this.eventInvoiceModel
          .find({ status: { $nin: ['CANCELLED', 'DRAFT'] } })
          .select({ eventDate: 1, paymentLogs: 1 })
          .lean(),
        this.transactionModel
          .find()
          .select({ type: 1, date: 1, amount: 1, categoryId: 1 })
          .lean(),
        this.expenseCategoryModel.find().lean(),
        this.incomeCategoryModel.find().lean(),
      ]);

    const availableYears = this.collectAvailableYears(
      invoices,
      transactions,
      now.year,
    );

    const expenseAcc = new Map<
      string,
      {
        totalAmount: number;
        transactionCount: number;
        monthlyAmounts: number[];
      }
    >();
    const incomeAcc = new Map<
      string,
      {
        totalAmount: number;
        transactionCount: number;
        monthlyAmounts: number[];
      }
    >();

    const mcCategory =
      incomeCategories.find((c) => c.isSystemDefault) ??
      incomeCategories.find((c) => c.name.toLowerCase() === 'mc') ??
      null;
    const mcCategoryKey = mcCategory?._id.toString() ?? 'system-mc';

    let totalExpense = 0;
    let totalIncome = 0;

    for (const inv of invoices) {
      for (const log of inv.paymentLogs ?? []) {
        if (!matchesDatePeriod(log.date, mode, year, null)) continue;
        const amt = Math.max(0, Math.round(log.amount || 0));
        if (amt <= 0) continue;
        totalIncome += amt;

        const bucket = incomeAcc.get(mcCategoryKey) ?? {
          totalAmount: 0,
          transactionCount: 0,
          monthlyAmounts: Array<number>(12).fill(0),
        };
        bucket.totalAmount += amt;
        bucket.transactionCount += 1;
        if (mode === 'yearly' && year !== null) {
          const idx = extractMonthIndex(log.date, year);
          if (idx >= 0) bucket.monthlyAmounts[idx] += amt;
        }
        incomeAcc.set(mcCategoryKey, bucket);
      }
    }

    for (const tx of transactions) {
      if (!matchesDatePeriod(tx.date, mode, year, null)) continue;
      const amt = Math.max(0, Math.round(tx.amount || 0));
      const catId = tx.categoryId.toString();

      if (tx.type === 'EXPENSE') {
        totalExpense += amt;
        const bucket = expenseAcc.get(catId) ?? {
          totalAmount: 0,
          transactionCount: 0,
          monthlyAmounts: Array<number>(12).fill(0),
        };
        bucket.totalAmount += amt;
        bucket.transactionCount += 1;
        if (mode === 'yearly' && year !== null) {
          const idx = extractMonthIndex(tx.date, year);
          if (idx >= 0) bucket.monthlyAmounts[idx] += amt;
        }
        expenseAcc.set(catId, bucket);
      } else {
        totalIncome += amt;
        const bucket = incomeAcc.get(catId) ?? {
          totalAmount: 0,
          transactionCount: 0,
          monthlyAmounts: Array<number>(12).fill(0),
        };
        bucket.totalAmount += amt;
        bucket.transactionCount += 1;
        if (mode === 'yearly' && year !== null) {
          const idx = extractMonthIndex(tx.date, year);
          if (idx >= 0) bucket.monthlyAmounts[idx] += amt;
        }
        incomeAcc.set(catId, bucket);
      }
    }

    const activeMonthsInAllTime =
      mode === 'all'
        ? Math.max(
            1,
            new Set(
              [
                ...transactions.map((t) => t.date?.slice(0, 7)),
                ...invoices.flatMap((i) =>
                  (i.paymentLogs ?? []).map((p) => p.date?.slice(0, 7)),
                ),
              ].filter(Boolean),
            ).size,
          )
        : 12;

    const expenseCatMap = new Map(
      expenseCategories.map((c) => [c._id.toString(), c]),
    );
    const incomeCatMap = new Map(
      incomeCategories.map((c) => [c._id.toString(), c]),
    );

    const expenseRecapIds = new Set<string>([
      ...expenseCategories
        .filter((c) => c.isActive)
        .map((c) => c._id.toString()),
      ...expenseAcc.keys(),
    ]);

    const expenseRecap: CategoryRecapItem[] = Array.from(expenseRecapIds)
      .map((catId) => {
        const cat = expenseCatMap.get(catId);
        const stats = expenseAcc.get(catId) ?? {
          totalAmount: 0,
          transactionCount: 0,
          monthlyAmounts: Array<number>(12).fill(0),
        };
        return {
          categoryId: catId,
          name: cat?.name ?? 'Kategori Terhapus',
          icon: cat?.icon ?? 'wallet',
          colorCode: cat?.colorCode ?? '#64748b',
          budgetType: cat?.budgetType ?? 'NONE',
          isActive: cat?.isActive ?? false,
          totalAmount: stats.totalAmount,
          transactionCount: stats.transactionCount,
          percentageOfTotal:
            totalExpense > 0
              ? Math.round((stats.totalAmount / totalExpense) * 1000) / 10
              : 0,
          averagePerMonth: Math.round(
            stats.totalAmount / activeMonthsInAllTime,
          ),
          monthlyAmounts: stats.monthlyAmounts,
        };
      })
      .sort(
        (a, b) => b.totalAmount - a.totalAmount || a.name.localeCompare(b.name),
      );

    const incomeRecapIds = new Set<string>([
      mcCategoryKey,
      ...incomeCategories
        .filter((c) => c.isActive)
        .map((c) => c._id.toString()),
      ...incomeAcc.keys(),
    ]);

    const incomeRecap: CategoryRecapItem[] = Array.from(incomeRecapIds)
      .map((catId) => {
        const cat =
          catId === mcCategoryKey ? mcCategory : incomeCatMap.get(catId);
        const stats = incomeAcc.get(catId) ?? {
          totalAmount: 0,
          transactionCount: 0,
          monthlyAmounts: Array<number>(12).fill(0),
        };
        return {
          categoryId: catId,
          name:
            cat?.name ?? (catId === mcCategoryKey ? 'MC' : 'Kategori Terhapus'),
          colorCode: cat?.colorCode ?? '#e11d48',
          isSystemDefault: cat?.isSystemDefault ?? catId === mcCategoryKey,
          isActive: cat?.isActive ?? false,
          totalAmount: stats.totalAmount,
          transactionCount: stats.transactionCount,
          percentageOfTotal:
            totalIncome > 0
              ? Math.round((stats.totalAmount / totalIncome) * 1000) / 10
              : 0,
          averagePerMonth: Math.round(
            stats.totalAmount / activeMonthsInAllTime,
          ),
          monthlyAmounts: stats.monthlyAmounts,
        };
      })
      .sort(
        (a, b) => b.totalAmount - a.totalAmount || a.name.localeCompare(b.name),
      );

    return {
      mode,
      year,
      totalExpense,
      totalIncome,
      availableYears,
      expenseCategories: expenseRecap,
      incomeCategories: incomeRecap,
    };
  }

  private collectAvailableYears(
    invoices: Array<{
      eventDate?: string;
      paymentLogs?: Array<{ date?: string }>;
    }>,
    transactions: Array<{ date?: string }>,
    currentYear: number,
  ): number[] {
    const years = new Set<number>([currentYear]);
    for (const inv of invoices) {
      const yEvent = extractYear(inv.eventDate);
      if (yEvent) years.add(yEvent);
      for (const log of inv.paymentLogs ?? []) {
        const yPay = extractYear(log.date);
        if (yPay) years.add(yPay);
      }
    }
    for (const tx of transactions) {
      const yTx = extractYear(tx.date);
      if (yTx) years.add(yTx);
    }
    return Array.from(years).sort((a, b) => b - a);
  }
}
