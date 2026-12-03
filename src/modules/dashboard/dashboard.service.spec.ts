import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  const setup = () => {
    const weddingCatId = new Types.ObjectId();
    const corporateCatId = new Types.ObjectId();
    const assistCatId = new Types.ObjectId();
    const marketingCatId = new Types.ObjectId();
    const mcIncomeCatId = new Types.ObjectId();
    const nonMcIncomeCatId = new Types.ObjectId();

    const todayIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const [todayYear, todayMonth, todayDay] = todayIso.split('-').map(Number);

    const shiftIso = (delta: number) => {
      const dt = new Date(
        Date.UTC(todayYear, todayMonth - 1, todayDay + delta),
      );
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    };

    const tomorrowIso = shiftIso(1);
    const yesterdayIso = shiftIso(-1);
    const currentMonthPrefix = `${todayYear}-${String(todayMonth).padStart(2, '0')}-`;

    const inv1Id = new Types.ObjectId();
    const inv2Id = new Types.ObjectId();

    const invoices = [
      {
        _id: inv1Id,
        invoiceNumber: `INV/${todayYear}/001`,
        clientName: 'Budi & Ani',
        clientPhone: '081234567890',
        eventCategoryId: weddingCatId,
        eventName: 'Wedding Budi & Ani',
        eventDate: tomorrowIso,
        eventTime: '09:00 - 14:00 WIB',
        venue: 'Hotel Mulia',
        status: 'DP',
        grandTotal: 5000000,
        totalPaid: 2000000,
        remainingBalance: 3000000,
        paymentLogs: [{ date: `${currentMonthPrefix}05`, amount: 2000000 }],
        todos: { hMinus1Done: false, hPlus1Done: false },
      },
      {
        _id: inv2Id,
        invoiceNumber: `INV/${todayYear}/002`,
        clientName: 'PT Maju Jaya',
        clientPhone: '628111222333',
        eventCategoryId: corporateCatId,
        eventName: 'Annual Gala Dinner',
        eventDate: yesterdayIso,
        eventTime: '18:00 - 22:00 WIB',
        venue: 'Ritz-Carlton',
        status: 'PAID',
        grandTotal: 4000000,
        totalPaid: 4000000,
        remainingBalance: 0,
        paymentLogs: [{ date: `${currentMonthPrefix}10`, amount: 4000000 }],
        todos: { hMinus1Done: true, hPlus1Done: false },
      },
    ];

    const transactions = [
      {
        type: 'EXPENSE',
        date: `${currentMonthPrefix}05`,
        amount: 350000,
        categoryId: assistCatId,
      },
      {
        type: 'EXPENSE',
        date: `${currentMonthPrefix}10`,
        amount: 500000,
        categoryId: marketingCatId,
      },
      {
        type: 'INCOME',
        date: `${currentMonthPrefix}12`,
        amount: 750000,
        categoryId: nonMcIncomeCatId,
      },
    ];

    const financeService = {
      getSummary: jest
        .fn()
        .mockImplementation(
          ({
            mode,
            month,
            year,
          }: {
            mode: 'monthly' | 'yearly';
            month?: number;
            year: number;
          }) => {
            if (mode === 'yearly') {
              return Promise.resolve({
                mode: 'yearly',
                month: null,
                year,
                activeEventCount: 2,
                grossProjection: 9000000,
                netEventProjection: 8200000,
                mcIncome: 6000000,
                manualIncome: 750000,
                actualCashInflow: 6750000,
                totalExpense: 850000,
                actualNetCashFlow: 5900000,
                transactionCount: 3,
                availableYears: [todayYear],
                monthlySeries: Array.from({ length: 12 }, (_, idx) => ({
                  month: idx + 1,
                  mcIncome: idx + 1 === todayMonth ? 6000000 : 0,
                  manualIncome: idx + 1 === todayMonth ? 750000 : 0,
                  totalIncome: idx + 1 === todayMonth ? 6750000 : 0,
                  totalExpense: idx + 1 === todayMonth ? 850000 : 0,
                  netCashFlow: idx + 1 === todayMonth ? 5900000 : 0,
                  eventCount: idx + 1 === todayMonth ? 2 : 0,
                })),
              });
            }

            const isCurrent = month === todayMonth && year === todayYear;
            return Promise.resolve({
              mode: 'monthly',
              month,
              year,
              activeEventCount: isCurrent ? 2 : 0,
              grossProjection: isCurrent ? 9000000 : 0,
              netEventProjection: isCurrent ? 8200000 : 0,
              mcIncome: isCurrent ? 6000000 : 0,
              manualIncome: isCurrent ? 750000 : 0,
              actualCashInflow: isCurrent ? 6750000 : 4000000,
              totalExpense: isCurrent ? 850000 : 500000,
              actualNetCashFlow: isCurrent ? 5900000 : 3500000,
              transactionCount: isCurrent ? 3 : 0,
              availableYears: [todayYear],
              monthlySeries: [],
            });
          },
        ),
      getMonthlyBudgets: jest.fn().mockResolvedValue({
        month: todayMonth,
        year: todayYear,
        activeEventCount: 2,
        actualCashInflow: 6750000,
        totalAllocatedBudget: 2000000,
        totalActualExpense: 850000,
        totalBudgetedExpense: 850000,
        remainingTotalBudget: 1150000,
        items: [
          {
            categoryId: assistCatId.toString(),
            name: 'Fee Assist',
            icon: 'users',
            colorCode: '#7c3aed',
            isMandatoryEventCost: true,
            isActive: true,
            budgetType: 'PER_EVENT',
            defaultBudgetValue: 300000,
            calculatedBudget: 600000,
            effectiveBudget: 600000,
            isOverridden: false,
            overrideAmount: null,
            overrideNote: '',
            canOverride: false,
            actualAmount: 350000,
            transactionCount: 1,
            remainingAmount: 250000,
            utilizationPercent: 58.3,
            healthStatus: 'SAFE',
            formulaText: '2 event × Rp 300.000',
          },
        ],
      }),
    };

    const eventInvoiceModel = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue(invoices),
        }),
      }),
      findById: jest.fn().mockImplementation((id: string) => {
        const found = invoices.find((i) => i._id.toString() === id);
        if (!found) return Promise.resolve(null);
        return Promise.resolve({
          ...found,
          markModified: jest.fn(),
          save: jest.fn().mockResolvedValue(found),
        });
      }),
    };

    const transactionModel = {
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(transactions),
      }),
    };

    const eventCategoryModel = {
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          { _id: weddingCatId, name: 'Wedding', colorCode: '#be123c' },
          { _id: corporateCatId, name: 'Corporate', colorCode: '#0284c7' },
        ]),
      }),
    };

    const expenseCategoryModel = {
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          { _id: assistCatId, name: 'Fee Assist', colorCode: '#7c3aed' },
          { _id: marketingCatId, name: 'Marketing', colorCode: '#e11d48' },
        ]),
      }),
    };

    const incomeCategoryModel = {
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            _id: mcIncomeCatId,
            name: 'MC',
            colorCode: '#e11d48',
            isSystemDefault: true,
          },
          {
            _id: nonMcIncomeCatId,
            name: 'Non-MC',
            colorCode: '#0284c7',
            isSystemDefault: false,
          },
        ]),
      }),
    };

    const messageTemplateModel = {
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            type: 'REMINDER_H_MINUS_1',
            content:
              'Halo {{clientName}}, besok {{eventName}} ({{remainingBalance}}).',
          },
        ]),
      }),
    };

    return {
      service: new DashboardService(
        financeService as never,
        eventInvoiceModel as never,
        transactionModel as never,
        eventCategoryModel as never,
        expenseCategoryModel as never,
        incomeCategoryModel as never,
        messageTemplateModel as never,
      ),
      inv1Id,
      todayMonth,
      todayYear,
    };
  };

  it('menggabungkan KPI keuangan, grafik harian/bulanan, distribusi kategori, kalender, dan To-Do H-1/H+1', async () => {
    const { service, todayMonth, todayYear } = setup();

    const summary = await service.getSummary({
      month: todayMonth,
      year: todayYear,
    });

    expect(summary.kpis.actualCashInflow).toBe(6750000);
    expect(summary.kpis.totalExpense).toBe(850000);
    expect(summary.kpis.outstandingReceivables).toBe(3000000);
    expect(summary.monthlyTrend).toHaveLength(12);
    expect(summary.dailyCashFlow.length).toBeGreaterThanOrEqual(28);
    expect(summary.expenseDistribution).toHaveLength(2);
    expect(summary.expenseDistribution[0].name).toBe('Marketing');
    expect(summary.incomeSourceDistribution.map((i) => i.name)).toEqual([
      'MC',
      'Non-MC',
    ]);
    expect(summary.eventCategoryBreakdown).toHaveLength(2);
    expect(summary.upcomingEvents.length).toBeGreaterThanOrEqual(1);
    expect(summary.todos.hMinus1).toHaveLength(1);
    expect(summary.todos.hMinus1[0].whatsappUrl).toContain(
      'https://wa.me/6281234567890',
    );
    expect(summary.todos.hPlus1).toHaveLength(1);
  });

  it('memperbarui status checklist To-Do H-1/H+1 dan melempar error jika ID tidak valid/tidak ada', async () => {
    const { service, inv1Id } = setup();

    const updated = await service.updateTodoState(inv1Id.toString(), {
      type: 'H_MINUS_1',
      done: true,
    });
    expect(updated.done).toBe(true);
    expect(updated.todos.hMinus1Done).toBe(true);

    await expect(
      service.updateTodoState('invalid-id', { type: 'H_MINUS_1', done: true }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.updateTodoState(new Types.ObjectId().toString(), {
        type: 'H_PLUS_1',
        done: true,
      }),
    ).rejects.toThrow(NotFoundException);
  });
});
