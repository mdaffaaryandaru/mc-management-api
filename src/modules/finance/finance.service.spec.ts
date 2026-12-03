import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { FinanceService } from './finance.service';

describe('FinanceService', () => {
  const setup = () => {
    const assistCatId = new Types.ObjectId();
    const sedekahCatId = new Types.ObjectId();
    const marketingCatId = new Types.ObjectId();
    const lainCatId = new Types.ObjectId();
    const mcIncomeCatId = new Types.ObjectId();
    const nonMcIncomeCatId = new Types.ObjectId();

    const invoices = [
      {
        eventDate: '2026-11-10',
        grandTotal: 4000000,
        estimatedMandatoryCosts: { assistFee: 300000, operationalCost: 100000 },
        paymentLogs: [{ date: '2026-11-05', amount: 2000000 }],
      },
      {
        eventDate: '2026-11-22',
        grandTotal: 5000000,
        estimatedMandatoryCosts: { assistFee: 300000, operationalCost: 200000 },
        paymentLogs: [{ date: '2026-11-20', amount: 3000000 }],
      },
      // Pembayaran dari event Desember tapi uang masuk di November
      {
        eventDate: '2026-12-08',
        grandTotal: 6000000,
        estimatedMandatoryCosts: { assistFee: 300000, operationalCost: 150000 },
        paymentLogs: [{ date: '2026-11-25', amount: 1500000 }],
      },
    ];

    const transactions = [
      {
        type: 'INCOME',
        date: '2026-11-18',
        amount: 500000,
        categoryId: nonMcIncomeCatId,
      },
      {
        type: 'EXPENSE',
        date: '2026-11-11',
        amount: 600000,
        categoryId: assistCatId,
      },
      {
        type: 'EXPENSE',
        date: '2026-11-26',
        amount: 1400000,
        categoryId: marketingCatId,
      },
      {
        type: 'EXPENSE',
        date: '2026-12-05',
        amount: 200000,
        categoryId: assistCatId,
      },
    ];

    const expenseCategories = [
      {
        _id: assistCatId,
        name: 'Fee Assist',
        icon: 'users',
        colorCode: '#7c3aed',
        isMandatoryEventCost: true,
        budgetType: 'PER_EVENT',
        defaultBudgetValue: 300000,
        isActive: true,
      },
      {
        _id: sedekahCatId,
        name: 'Sedekah',
        icon: 'heart-handshake',
        colorCode: '#16a34a',
        isMandatoryEventCost: false,
        budgetType: 'PERCENTAGE',
        defaultBudgetValue: 10,
        isActive: true,
      },
      {
        _id: marketingCatId,
        name: 'Marketing',
        icon: 'megaphone',
        colorCode: '#e11d48',
        isMandatoryEventCost: false,
        budgetType: 'FIXED',
        defaultBudgetValue: 1000000,
        isActive: true,
      },
      {
        _id: lainCatId,
        name: 'Lain-lain',
        icon: 'tag',
        colorCode: '#64748b',
        isMandatoryEventCost: false,
        budgetType: 'NONE',
        defaultBudgetValue: 0,
        isActive: true,
      },
    ];

    const incomeCategories = [
      {
        _id: mcIncomeCatId,
        name: 'MC',
        colorCode: '#e11d48',
        isSystemDefault: true,
        isActive: true,
      },
      {
        _id: nonMcIncomeCatId,
        name: 'Non-MC',
        colorCode: '#0284c7',
        isSystemDefault: false,
        isActive: true,
      },
    ];

    const overrides = [
      {
        _id: new Types.ObjectId(),
        month: 11,
        year: 2026,
        expenseCategoryId: marketingCatId,
        customBudgetAmount: 1500000,
        note: 'Promo akhir tahun',
      },
    ];

    const eventInvoiceModel = {
      find: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue(invoices),
        }),
      }),
    };

    const transactionModel = {
      find: jest
        .fn()
        .mockImplementation((filter?: { date?: { $regex?: string } }) => {
          const regex = filter?.date?.$regex;
          const filtered = regex
            ? transactions.filter((t) => new RegExp(regex).test(t.date))
            : transactions;
          return {
            select: jest.fn().mockReturnValue({
              lean: jest.fn().mockResolvedValue(filtered),
            }),
          };
        }),
    };

    const budgetOverrideModel = {
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(overrides),
      }),
      findOneAndUpdate: jest.fn().mockResolvedValue({
        _id: new Types.ObjectId(),
        month: 11,
        year: 2026,
        expenseCategoryId: marketingCatId,
        customBudgetAmount: 2000000,
        note: 'Boost IG',
      }),
      deleteOne: jest.fn().mockResolvedValue({ deletedCount: 1 }),
    };

    const expenseCategoryModel = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue(expenseCategories),
        }),
        lean: jest.fn().mockResolvedValue(expenseCategories),
      }),
      findById: jest.fn().mockImplementation((id: string) => ({
        lean: jest
          .fn()
          .mockResolvedValue(
            expenseCategories.find((c) => c._id.toString() === id) ?? null,
          ),
      })),
    };

    const incomeCategoryModel = {
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(incomeCategories),
      }),
    };

    return {
      service: new FinanceService(
        eventInvoiceModel as never,
        transactionModel as never,
        budgetOverrideModel as never,
        expenseCategoryModel as never,
        incomeCategoryModel as never,
      ),
      eventInvoiceModel,
      assistCatId,
      sedekahCatId,
      marketingCatId,
      lainCatId,
      budgetOverrideModel,
    };
  };

  it('menghitung 4 metrik keuangan bulanan & mengecualikan DRAFT/CANCELLED', async () => {
    const { service, eventInvoiceModel } = setup();

    const summary = await service.getSummary({
      mode: 'monthly',
      month: 11,
      year: 2026,
    });

    expect(eventInvoiceModel.find).toHaveBeenCalledWith({
      status: { $nin: ['CANCELLED', 'DRAFT'] },
    });
    expect(summary.activeEventCount).toBe(2);
    expect(summary.grossProjection).toBe(9000000);
    // 9.000.000 - (400.000 + 500.000)
    expect(summary.netEventProjection).toBe(8100000);
    // MC inflow Nov: 2jt + 3jt + 1.5jt = 6.5jt; Non-MC = 500rb
    expect(summary.mcIncome).toBe(6500000);
    expect(summary.manualIncome).toBe(500000);
    expect(summary.actualCashInflow).toBe(7000000);
    // Expense Nov: 600rb + 1.4jt = 2jt
    expect(summary.totalExpense).toBe(2000000);
    expect(summary.actualNetCashFlow).toBe(5000000);
  });

  it('menghitung Hybrid Budgeting (PER_EVENT, PERCENTAGE, FIXED + Override, NONE)', async () => {
    const { service, assistCatId, sedekahCatId, marketingCatId, lainCatId } =
      setup();

    const budgets = await service.getMonthlyBudgets({ month: 11, year: 2026 });

    expect(budgets.activeEventCount).toBe(2);
    expect(budgets.actualCashInflow).toBe(7000000);

    const assist = budgets.items.find(
      (i) => i.categoryId === assistCatId.toString(),
    )!;
    // 2 event * 300.000 = 600.000, actual = 600.000 => 100% WARNING
    expect(assist.effectiveBudget).toBe(600000);
    expect(assist.utilizationPercent).toBe(100);
    expect(assist.healthStatus).toBe('WARNING');
    expect(assist.canOverride).toBe(false);

    const sedekah = budgets.items.find(
      (i) => i.categoryId === sedekahCatId.toString(),
    )!;
    // 10% * 7.000.000 = 700.000
    expect(sedekah.effectiveBudget).toBe(700000);
    expect(sedekah.healthStatus).toBe('SAFE');

    const marketing = budgets.items.find(
      (i) => i.categoryId === marketingCatId.toString(),
    )!;
    // Override 1.500.000 menggantikan default 1.000.000; actual 1.400.000 => 93.3% WARNING
    expect(marketing.calculatedBudget).toBe(1000000);
    expect(marketing.effectiveBudget).toBe(1500000);
    expect(marketing.isOverridden).toBe(true);
    expect(marketing.canOverride).toBe(true);
    expect(marketing.healthStatus).toBe('WARNING');

    const lain = budgets.items.find(
      (i) => i.categoryId === lainCatId.toString(),
    )!;
    expect(lain.healthStatus).toBe('NO_BUDGET');
    expect(lain.utilizationPercent).toBeNull();
  });

  it('menolak override bulanan untuk kategori non-FIXED', async () => {
    const { service, assistCatId } = setup();

    await expect(
      service.upsertBudgetOverride({
        month: 11,
        year: 2026,
        expenseCategoryId: assistCatId.toString(),
        customBudgetAmount: 500000,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('menghasilkan rekapitulasi tahunan 12 bulan per kategori', async () => {
    const { service, marketingCatId } = setup();

    const recap = await service.getCategoryRecap({
      mode: 'yearly',
      year: 2026,
    });

    expect(recap.totalExpense).toBe(2200000);
    expect(recap.totalIncome).toBe(7000000);
    const marketing = recap.expenseCategories.find(
      (c) => c.categoryId === marketingCatId.toString(),
    )!;
    expect(marketing.totalAmount).toBe(1400000);
    expect(marketing.monthlyAmounts[10]).toBe(1400000); // Index 10 = November
  });
});
