import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import {
  EventCategory,
  EventCategoryDocument,
} from '../event-categories/entities/event-category.entity';
import {
  EventInvoice,
  EventInvoiceDocument,
  EventInvoiceStatus,
  EventReminder,
} from '../events-invoices/entities/event-invoice.entity';
import {
  ExpenseBudgetType,
  ExpenseCategory,
  ExpenseCategoryDocument,
} from '../expense-categories/entities/expense-category.entity';
import { BudgetHealthStatus, FinanceService } from '../finance/finance.service';
import {
  type DashboardGoogleCalendarEvent,
  type DashboardGoogleCalendarSyncMeta,
  GoogleCalendarService,
} from '../google-calendar/google-calendar.service';
import {
  IncomeCategory,
  IncomeCategoryDocument,
} from '../income-categories/entities/income-category.entity';
import {
  MessageTemplate,
  MessageTemplateDocument,
} from '../message-templates/entities/message-template.entity';
import {
  Transaction,
  TransactionDocument,
} from '../transactions/entities/transaction.entity';
import {
  CreateManualTodoDto,
  DashboardSummaryQueryDto,
  UpdateDashboardTodoDto,
  UpdateManualTodoDto,
} from './dtos/dashboard.dto';
import {
  ManualTodo,
  ManualTodoDocument,
} from './entities/manual-todo.entity';

const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const INVOICE_STATUS_META: Record<
  Exclude<EventInvoiceStatus, 'CANCELLED'>,
  string
> = {
  PAID: 'Lunas',
  DP: 'DP / Sebagian',
  UNPAID: 'Belum Bayar',
  DRAFT: 'Draft',
};

export interface DashboardEventCategoryRef {
  id: string;
  name: string;
  colorCode: string;
}

export interface DashboardCalendarEvent {
  id: string;
  invoiceNumber: string;
  eventName: string;
  clientName: string;
  clientPhone: string;
  eventDate: string;
  eventTime: string;
  venue: string;
  status: EventInvoiceStatus;
  grandTotal: number;
  totalPaid: number;
  remainingBalance: number;
  eventCategory: DashboardEventCategoryRef | null;
  reminders?: EventReminder[];
}

export interface DashboardUpcomingEvent extends DashboardCalendarEvent {
  daysUntil: number;
}

export interface DashboardTodoItem {
  eventId: string;
  invoiceNumber: string;
  type: 'H_MINUS_1' | 'H_PLUS_1';
  clientName: string;
  clientPhone: string;
  eventName: string;
  eventDate: string;
  eventTime: string;
  venue: string;
  remainingBalance: number;
  done: boolean;
  whatsappMessage: string;
  whatsappUrl: string;
}

export interface DashboardDailyCashFlowPoint {
  day: number;
  date: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export interface DashboardMonthlyTrendPoint {
  month: number;
  label: string;
  mcIncome: number;
  manualIncome: number;
  totalIncome: number;
  totalExpense: number;
  netCashFlow: number;
  eventCount: number;
}

export interface DashboardDistributionItem {
  categoryId: string;
  name: string;
  colorCode: string;
  amount: number;
  count: number;
  percentage: number;
}

export interface DashboardEventCategoryBreakdown {
  categoryId: string;
  name: string;
  colorCode: string;
  eventCount: number;
  totalRevenue: number;
  paidAmount: number;
}

export interface DashboardInvoiceStatusBreakdown {
  status: Exclude<EventInvoiceStatus, 'CANCELLED'>;
  label: string;
  count: number;
  totalAmount: number;
  remainingBalance: number;
}

export interface DashboardBudgetHighlight {
  categoryId: string;
  name: string;
  colorCode: string;
  budgetType: ExpenseBudgetType;
  effectiveBudget: number;
  actualAmount: number;
  utilizationPercent: number;
  healthStatus: BudgetHealthStatus;
}

export interface DashboardManualTodoItem {
  id: string;
  title: string;
  note: string;
  dueDate: string | null;
  done: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummaryResponse {
  period: {
    month: number;
    year: number;
    todayIso: string;
    tomorrowIso: string;
    yesterdayIso: string;
    availableYears: number[];
  };
  kpis: {
    actualCashInflow: number;
    totalExpense: number;
    actualNetCashFlow: number;
    grossProjection: number;
    netEventProjection: number;
    activeEventsThisMonth: number;
    outstandingReceivables: number;
    upcomingEventsCount: number;
    incomeChangePercent: number | null;
    expenseChangePercent: number | null;
  };
  monthlyTrend: DashboardMonthlyTrendPoint[];
  dailyCashFlow: DashboardDailyCashFlowPoint[];
  expenseDistribution: DashboardDistributionItem[];
  incomeSourceDistribution: DashboardDistributionItem[];
  eventCategoryBreakdown: DashboardEventCategoryBreakdown[];
  invoiceStatusBreakdown: DashboardInvoiceStatusBreakdown[];
  budgetSummary: {
    totalAllocatedBudget: number;
    totalBudgetedExpense: number;
    remainingTotalBudget: number;
    highlights: DashboardBudgetHighlight[];
  };
  calendarEvents: DashboardCalendarEvent[];
  googleCalendarEvents: DashboardGoogleCalendarEvent[];
  googleCalendarSync: DashboardGoogleCalendarSyncMeta;
  upcomingEvents: DashboardUpcomingEvent[];
  reminderEvents: DashboardUpcomingEvent[];
  todos: {
    hMinus1: DashboardTodoItem[];
    hPlus1: DashboardTodoItem[];
    manual: DashboardManualTodoItem[];
  };
}

function jakartaTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function calcPercentChange(current: number, previous: number): number | null {
  if (previous <= 0) {
    return current > 0 ? 100 : null;
  }
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function formatRupiahPlain(amount: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(amount)))}`;
}

function normalizeWaPhone(raw: string): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function renderTemplateText(
  template: string,
  vars: Record<string, string>,
): string {
  return template.replace(
    /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
    (_full: string, key: string) => vars[key] ?? '',
  );
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly financeService: FinanceService,
    @InjectModel(EventInvoice.name)
    private readonly eventInvoiceModel: Model<EventInvoiceDocument>,
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    @InjectModel(EventCategory.name)
    private readonly eventCategoryModel: Model<EventCategoryDocument>,
    @InjectModel(ExpenseCategory.name)
    private readonly expenseCategoryModel: Model<ExpenseCategoryDocument>,
    @InjectModel(IncomeCategory.name)
    private readonly incomeCategoryModel: Model<IncomeCategoryDocument>,
    @InjectModel(MessageTemplate.name)
    private readonly messageTemplateModel: Model<MessageTemplateDocument>,
    @Optional()
    private readonly googleCalendarService?: GoogleCalendarService,
    @Optional()
    @InjectModel(ManualTodo.name)
    private readonly manualTodoModel?: Model<ManualTodoDocument>,
  ) {}

  async getSummary(
    query?: DashboardSummaryQueryDto,
    currentUser?: AuthUser,
  ): Promise<DashboardSummaryResponse> {
    const todayIso = jakartaTodayIso();
    const tomorrowIso = shiftIsoDate(todayIso, 1);
    const yesterdayIso = shiftIsoDate(todayIso, -1);
    const [todayYear, todayMonth] = todayIso.split('-').map(Number);

    const month = query?.month ?? todayMonth;
    const year = query?.year ?? todayYear;
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}-`;
    const yearPrefix = `${year}-`;

    const defaultGoogleCalendarData: {
      sync: DashboardGoogleCalendarSyncMeta;
      events: DashboardGoogleCalendarEvent[];
    } = {
      sync: {
        configured: false,
        connected: false,
        twoWayEnabled: false,
        autoPushEvents: true,
        googleEmail: null,
        calendarSummary: null,
        lastSyncedAt: null,
        lastError: null,
      },
      events: [],
    };

    const [
      monthFinance,
      prevMonthFinance,
      yearlyFinance,
      monthlyBudgets,
      allInvoices,
      monthTransactions,
      eventCategories,
      expenseCategories,
      incomeCategories,
      templates,
      googleCalendarData,
      manualTodoDocs,
    ] = await Promise.all([
      this.financeService.getSummary({ mode: 'monthly', month, year }),
      this.financeService.getSummary({
        mode: 'monthly',
        month: prevMonth,
        year: prevYear,
      }),
      this.financeService.getSummary({ mode: 'yearly', year }),
      this.financeService.getMonthlyBudgets({ month, year }),
      this.eventInvoiceModel
        .find({ status: { $ne: 'CANCELLED' } })
        .sort({ eventDate: 1, eventTime: 1, invoiceNumber: 1 })
        .lean(),
      this.transactionModel
        .find({ date: { $regex: `^${monthPrefix}` } })
        .lean(),
      this.eventCategoryModel.find().lean(),
      this.expenseCategoryModel.find().lean(),
      this.incomeCategoryModel.find().lean(),
      this.messageTemplateModel.find({ isActive: true }).lean(),
      this.googleCalendarService
        ? this.googleCalendarService.getDashboardCalendarData(
            currentUser?.id,
            year,
            month,
          )
        : Promise.resolve(defaultGoogleCalendarData),
      this.manualTodoModel && currentUser?.id && Types.ObjectId.isValid(currentUser.id)
        ? this.manualTodoModel
            .find({ userId: new Types.ObjectId(currentUser.id) })
            .sort({ done: 1, dueDate: 1, createdAt: -1 })
            .limit(100)
            .lean()
        : Promise.resolve([]),
    ]);

    const eventCatMap = new Map(
      eventCategories.map((c) => [
        c._id.toString(),
        {
          id: c._id.toString(),
          name: c.name,
          colorCode: c.colorCode || '#be123c',
        },
      ]),
    );
    const expenseCatMap = new Map(
      expenseCategories.map((c) => [c._id.toString(), c]),
    );
    const incomeCatMap = new Map(
      incomeCategories.map((c) => [c._id.toString(), c]),
    );

    const totalDays = daysInMonth(year, month);
    const dailyCashFlow: DashboardDailyCashFlowPoint[] = Array.from(
      { length: totalDays },
      (_, idx) => {
        const day = idx + 1;
        const dd = String(day).padStart(2, '0');
        return {
          day,
          date: `${monthPrefix}${dd}`,
          label: dd,
          income: 0,
          expense: 0,
          net: 0,
        };
      },
    );

    const expenseByCat = new Map<string, { amount: number; count: number }>();
    const incomeByCat = new Map<string, { amount: number; count: number }>();

    const mcCategory =
      incomeCategories.find((c) => c.isSystemDefault) ??
      incomeCategories.find((c) => c.name.toLowerCase() === 'mc') ??
      null;
    const mcCatKey = mcCategory?._id.toString() ?? 'system-mc';

    let totalMonthIncome = 0;
    let totalMonthExpense = 0;

    for (const tx of monthTransactions) {
      const amt = Math.max(0, Math.round(tx.amount || 0));
      const dayNum = Number(tx.date?.slice(8, 10));
      const catId = tx.categoryId.toString();

      if (tx.type === 'INCOME') {
        totalMonthIncome += amt;
        if (dayNum >= 1 && dayNum <= totalDays) {
          dailyCashFlow[dayNum - 1].income += amt;
        }
        const prev = incomeByCat.get(catId) ?? { amount: 0, count: 0 };
        incomeByCat.set(catId, {
          amount: prev.amount + amt,
          count: prev.count + 1,
        });
      } else {
        totalMonthExpense += amt;
        if (dayNum >= 1 && dayNum <= totalDays) {
          dailyCashFlow[dayNum - 1].expense += amt;
        }
        const prev = expenseByCat.get(catId) ?? { amount: 0, count: 0 };
        expenseByCat.set(catId, {
          amount: prev.amount + amt,
          count: prev.count + 1,
        });
      }
    }

    let outstandingReceivables = 0;
    let upcomingEventsCount = 0;
    const calendarEvents: DashboardCalendarEvent[] = [];
    const upcomingEvents: DashboardUpcomingEvent[] = [];
    const reminderEvents: DashboardUpcomingEvent[] = [];

    const statusAcc = new Map<
      Exclude<EventInvoiceStatus, 'CANCELLED'>,
      { count: number; totalAmount: number; remainingBalance: number }
    >([
      ['PAID', { count: 0, totalAmount: 0, remainingBalance: 0 }],
      ['DP', { count: 0, totalAmount: 0, remainingBalance: 0 }],
      ['UNPAID', { count: 0, totalAmount: 0, remainingBalance: 0 }],
      ['DRAFT', { count: 0, totalAmount: 0, remainingBalance: 0 }],
    ]);

    const eventCatAcc = new Map<
      string,
      { eventCount: number; totalRevenue: number; paidAmount: number }
    >();

    const hMinus1Todos: DashboardTodoItem[] = [];
    const hPlus1Todos: DashboardTodoItem[] = [];

    const h1Template = templates.find((t) => t.type === 'REMINDER_H_MINUS_1');
    const hp1Template = templates.find((t) => t.type === 'THANK_YOU_H_PLUS_1');

    for (const inv of allInvoices) {
      const status = inv.status as Exclude<EventInvoiceStatus, 'CANCELLED'>;
      const grandTotal = Math.max(0, Math.round(inv.grandTotal || 0));
      const totalPaid = Math.max(0, Math.round(inv.totalPaid || 0));
      const remainingBalance = Math.max(
        0,
        Math.round(inv.remainingBalance || 0),
      );
      const isOperational = status !== 'DRAFT';

      if (isOperational && (status === 'UNPAID' || status === 'DP')) {
        outstandingReceivables += remainingBalance;
      }

      if (isOperational) {
        for (const log of inv.paymentLogs ?? []) {
          if (log.date?.startsWith(monthPrefix)) {
            const amt = Math.max(0, Math.round(log.amount || 0));
            if (amt > 0) {
              totalMonthIncome += amt;
              const dayNum = Number(log.date.slice(8, 10));
              if (dayNum >= 1 && dayNum <= totalDays) {
                dailyCashFlow[dayNum - 1].income += amt;
              }
              const prev = incomeByCat.get(mcCatKey) ?? { amount: 0, count: 0 };
              incomeByCat.set(mcCatKey, {
                amount: prev.amount + amt,
                count: prev.count + 1,
              });
            }
          }
        }
      }

      if (inv.eventDate?.startsWith(yearPrefix)) {
        const statusBucket = statusAcc.get(status);
        if (statusBucket) {
          statusBucket.count += 1;
          statusBucket.totalAmount += grandTotal;
          statusBucket.remainingBalance += remainingBalance;
        }

        if (isOperational) {
          const evCatId = inv.eventCategoryId.toString();
          const catBucket = eventCatAcc.get(evCatId) ?? {
            eventCount: 0,
            totalRevenue: 0,
            paidAmount: 0,
          };
          catBucket.eventCount += 1;
          catBucket.totalRevenue += grandTotal;
          catBucket.paidAmount += totalPaid;
          eventCatAcc.set(evCatId, catBucket);
        }
      }

      const categoryRef =
        eventCatMap.get(inv.eventCategoryId.toString()) ?? null;

      const mappedEvent: DashboardCalendarEvent = {
        id: inv._id.toString(),
        invoiceNumber: inv.invoiceNumber,
        eventName: inv.eventName,
        clientName: inv.clientName,
        clientPhone: inv.clientPhone,
        eventDate: inv.eventDate,
        eventTime: inv.eventTime ?? '',
        venue: inv.venue,
        status: inv.status,
        grandTotal,
        totalPaid,
        remainingBalance,
        eventCategory: categoryRef,
        reminders: (inv.reminders ?? []).map((r) => ({
          method: r.method,
          value: r.value,
          unit: r.unit,
        })),
      };

      if (inv.eventDate?.startsWith(monthPrefix)) {
        calendarEvents.push(mappedEvent);
      }

      if (isOperational && inv.eventDate >= todayIso) {
        upcomingEventsCount += 1;
        const upcomingItem: DashboardUpcomingEvent = {
          ...mappedEvent,
          daysUntil: diffDaysIso(todayIso, inv.eventDate),
        };
        if (upcomingEvents.length < 6) {
          upcomingEvents.push(upcomingItem);
        }
        if ((mappedEvent.reminders?.length ?? 0) > 0) {
          reminderEvents.push(upcomingItem);
        }
      }

      if (isOperational && inv.eventDate === tomorrowIso) {
        const vars = {
          clientName: inv.clientName,
          eventName: inv.eventName,
          eventDate: inv.eventDate,
          eventTime: inv.eventTime || '-',
          venue: inv.venue || '-',
          remainingBalance: formatRupiahPlain(remainingBalance),
          invoiceNumber: inv.invoiceNumber,
        };
        const msg = h1Template?.content
          ? renderTemplateText(h1Template.content, vars)
          : `Halo ${inv.clientName}, mengingatkan persiapan acara ${inv.eventName} besok (${inv.eventDate}) di ${inv.venue}.${remainingBalance > 0 ? ` Sisa pelunasan sebesar ${formatRupiahPlain(remainingBalance)}.` : ''} Sampai jumpa besok!`;
        const phone = normalizeWaPhone(inv.clientPhone);
        hMinus1Todos.push({
          eventId: inv._id.toString(),
          invoiceNumber: inv.invoiceNumber,
          type: 'H_MINUS_1',
          clientName: inv.clientName,
          clientPhone: inv.clientPhone,
          eventName: inv.eventName,
          eventDate: inv.eventDate,
          eventTime: inv.eventTime ?? '',
          venue: inv.venue,
          remainingBalance,
          done: Boolean(inv.todos?.hMinus1Done),
          whatsappMessage: msg,
          whatsappUrl: phone
            ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
            : '',
        });
      }

      if (isOperational && inv.eventDate === yesterdayIso) {
        const vars = {
          clientName: inv.clientName,
          eventName: inv.eventName,
          eventDate: inv.eventDate,
          eventTime: inv.eventTime || '-',
          venue: inv.venue || '-',
          remainingBalance: formatRupiahPlain(remainingBalance),
          invoiceNumber: inv.invoiceNumber,
        };
        const msg = hp1Template?.content
          ? renderTemplateText(hp1Template.content, vars)
          : `Halo ${inv.clientName}, terima kasih banyak atas kepercayaannya pada acara ${inv.eventName} kemarin! Boleh share dokumentasi/testimoni jika berkenan ya.`;
        const phone = normalizeWaPhone(inv.clientPhone);
        hPlus1Todos.push({
          eventId: inv._id.toString(),
          invoiceNumber: inv.invoiceNumber,
          type: 'H_PLUS_1',
          clientName: inv.clientName,
          clientPhone: inv.clientPhone,
          eventName: inv.eventName,
          eventDate: inv.eventDate,
          eventTime: inv.eventTime ?? '',
          venue: inv.venue,
          remainingBalance,
          done: Boolean(inv.todos?.hPlus1Done),
          whatsappMessage: msg,
          whatsappUrl: phone
            ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
            : '',
        });
      }
    }

    for (const point of dailyCashFlow) {
      point.net = point.income - point.expense;
    }

    const monthlyTrend: DashboardMonthlyTrendPoint[] =
      yearlyFinance.monthlySeries.map((pt) => ({
        ...pt,
        label: SHORT_MONTHS_ID[pt.month - 1] ?? String(pt.month),
      }));

    const expenseDistribution: DashboardDistributionItem[] = Array.from(
      expenseByCat.entries(),
    )
      .map(([categoryId, stats]) => {
        const cat = expenseCatMap.get(categoryId);
        return {
          categoryId,
          name: cat?.name ?? 'Kategori Terhapus',
          colorCode: cat?.colorCode ?? '#64748b',
          amount: stats.amount,
          count: stats.count,
          percentage:
            totalMonthExpense > 0
              ? Math.round((stats.amount / totalMonthExpense) * 1000) / 10
              : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));

    const incomeSourceDistribution: DashboardDistributionItem[] = Array.from(
      incomeByCat.entries(),
    )
      .map(([categoryId, stats]) => {
        const cat =
          categoryId === mcCatKey ? mcCategory : incomeCatMap.get(categoryId);
        return {
          categoryId,
          name:
            cat?.name ?? (categoryId === mcCatKey ? 'MC' : 'Kategori Terhapus'),
          colorCode: cat?.colorCode ?? '#e11d48',
          amount: stats.amount,
          count: stats.count,
          percentage:
            totalMonthIncome > 0
              ? Math.round((stats.amount / totalMonthIncome) * 1000) / 10
              : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));

    const eventCategoryBreakdown: DashboardEventCategoryBreakdown[] =
      Array.from(eventCatAcc.entries())
        .map(([categoryId, stats]) => {
          const cat = eventCatMap.get(categoryId);
          return {
            categoryId,
            name: cat?.name ?? 'Kategori Acara',
            colorCode: cat?.colorCode ?? '#be123c',
            eventCount: stats.eventCount,
            totalRevenue: stats.totalRevenue,
            paidAmount: stats.paidAmount,
          };
        })
        .sort(
          (a, b) =>
            b.totalRevenue - a.totalRevenue || b.eventCount - a.eventCount,
        );

    const invoiceStatusBreakdown: DashboardInvoiceStatusBreakdown[] = (
      ['PAID', 'DP', 'UNPAID', 'DRAFT'] as const
    ).map((status) => {
      const bucket = statusAcc.get(status) ?? {
        count: 0,
        totalAmount: 0,
        remainingBalance: 0,
      };
      return {
        status,
        label: INVOICE_STATUS_META[status],
        ...bucket,
      };
    });

    const budgetHighlights: DashboardBudgetHighlight[] = monthlyBudgets.items
      .filter((item) => item.budgetType !== 'NONE')
      .map((item) => ({
        categoryId: item.categoryId,
        name: item.name,
        colorCode: item.colorCode,
        budgetType: item.budgetType,
        effectiveBudget: item.effectiveBudget,
        actualAmount: item.actualAmount,
        utilizationPercent: item.utilizationPercent ?? 0,
        healthStatus: item.healthStatus,
      }))
      .sort((a, b) => b.utilizationPercent - a.utilizationPercent)
      .slice(0, 6);

    return {
      period: {
        month,
        year,
        todayIso,
        tomorrowIso,
        yesterdayIso,
        availableYears: monthFinance.availableYears,
      },
      kpis: {
        actualCashInflow: monthFinance.actualCashInflow,
        totalExpense: monthFinance.totalExpense,
        actualNetCashFlow: monthFinance.actualNetCashFlow,
        grossProjection: monthFinance.grossProjection,
        netEventProjection: monthFinance.netEventProjection,
        activeEventsThisMonth: monthFinance.activeEventCount,
        outstandingReceivables,
        upcomingEventsCount,
        incomeChangePercent: calcPercentChange(
          monthFinance.actualCashInflow,
          prevMonthFinance.actualCashInflow,
        ),
        expenseChangePercent: calcPercentChange(
          monthFinance.totalExpense,
          prevMonthFinance.totalExpense,
        ),
      },
      monthlyTrend,
      dailyCashFlow,
      expenseDistribution,
      incomeSourceDistribution,
      eventCategoryBreakdown,
      invoiceStatusBreakdown,
      budgetSummary: {
        totalAllocatedBudget: monthlyBudgets.totalAllocatedBudget,
        totalBudgetedExpense: monthlyBudgets.totalBudgetedExpense,
        remainingTotalBudget: monthlyBudgets.remainingTotalBudget,
        highlights: budgetHighlights,
      },
      calendarEvents,
      googleCalendarEvents: googleCalendarData.events,
      googleCalendarSync: googleCalendarData.sync,
      upcomingEvents,
      reminderEvents,
      todos: {
        hMinus1: hMinus1Todos,
        hPlus1: hPlus1Todos,
        manual: manualTodoDocs.map((item) => this.serializeManualTodo(item)),
      },
    };
  }

  async updateTodoState(eventId: string, dto: UpdateDashboardTodoDto) {
    if (!Types.ObjectId.isValid(eventId)) {
      throw new BadRequestException('ID Event/Invoice tidak valid.');
    }

    const doc = await this.eventInvoiceModel.findById(eventId);
    if (!doc) {
      throw new NotFoundException('Event/Invoice tidak ditemukan.');
    }

    const currentTodos = doc.todos ?? {
      hMinus1Done: false,
      hPlus1Done: false,
    };

    if (dto.type === 'H_MINUS_1') {
      currentTodos.hMinus1Done = dto.done;
    } else {
      currentTodos.hPlus1Done = dto.done;
    }

    doc.todos = currentTodos;
    doc.markModified('todos');
    await doc.save();

    return {
      eventId: doc._id.toString(),
      type: dto.type,
      done: dto.done,
      todos: doc.todos,
    };
  }

  private serializeManualTodo(doc: {
    _id: Types.ObjectId;
    title: string;
    note?: string;
    dueDate?: string | null;
    done?: boolean;
    createdAt?: Date;
    updatedAt?: Date;
  }): DashboardManualTodoItem {
    return {
      id: doc._id.toString(),
      title: doc.title,
      note: doc.note ?? '',
      dueDate: doc.dueDate ?? null,
      done: Boolean(doc.done),
      createdAt: doc.createdAt
        ? new Date(doc.createdAt).toISOString()
        : new Date().toISOString(),
      updatedAt: doc.updatedAt
        ? new Date(doc.updatedAt).toISOString()
        : new Date().toISOString(),
    };
  }

  async createManualTodo(
    userId: string,
    dto: CreateManualTodoDto,
  ): Promise<DashboardManualTodoItem> {
    if (!this.manualTodoModel || !Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('Identitas pengguna tidak valid.');
    }
    const created = await this.manualTodoModel.create({
      userId: new Types.ObjectId(userId),
      title: dto.title.trim(),
      note: dto.note?.trim() ?? '',
      dueDate: dto.dueDate ?? null,
      done: false,
      completedAt: null,
    });
    return this.serializeManualTodo(created);
  }

  async updateManualTodo(
    userId: string,
    id: string,
    dto: UpdateManualTodoDto,
  ): Promise<DashboardManualTodoItem> {
    if (
      !this.manualTodoModel ||
      !Types.ObjectId.isValid(userId) ||
      !Types.ObjectId.isValid(id)
    ) {
      throw new BadRequestException('ID catatan/tugas tidak valid.');
    }

    const doc = await this.manualTodoModel.findOne({
      _id: new Types.ObjectId(id),
      userId: new Types.ObjectId(userId),
    });
    if (!doc) {
      throw new NotFoundException('Catatan/tugas tidak ditemukan.');
    }

    if (dto.title !== undefined) doc.title = dto.title.trim();
    if (dto.note !== undefined) doc.note = dto.note.trim();
    if (dto.dueDate !== undefined) doc.dueDate = dto.dueDate;
    if (dto.done !== undefined) {
      doc.done = dto.done;
      doc.completedAt = dto.done ? new Date() : null;
    }

    await doc.save();
    return this.serializeManualTodo(doc);
  }

  async deleteManualTodo(
    userId: string,
    id: string,
  ): Promise<{ id: string; deleted: boolean }> {
    if (
      !this.manualTodoModel ||
      !Types.ObjectId.isValid(userId) ||
      !Types.ObjectId.isValid(id)
    ) {
      throw new BadRequestException('ID catatan/tugas tidak valid.');
    }

    const deleted = await this.manualTodoModel.findOneAndDelete({
      _id: new Types.ObjectId(id),
      userId: new Types.ObjectId(userId),
    });
    if (!deleted) {
      throw new NotFoundException('Catatan/tugas tidak ditemukan.');
    }

    return { id: deleted._id.toString(), deleted: true };
  }
}
