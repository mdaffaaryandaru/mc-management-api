import { Types } from 'mongoose';
import { ExpenseCategoriesService } from './expense-categories.service';

describe('ExpenseCategoriesService', () => {
  const setup = (
    options: {
      exists?: boolean;
      findById?: unknown;
    } = {},
  ) => {
    const created = {
      _id: new Types.ObjectId(),
      name: 'Transport',
      icon: 'car',
      colorCode: '#0284c7',
      isMandatoryEventCost: true,
      budgetType: 'PER_EVENT' as const,
      defaultBudgetValue: 150000,
      isActive: true,
    };
    const chain = {
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([created]),
    };
    const model = {
      find: jest.fn().mockReturnValue(chain),
      exists: jest.fn().mockResolvedValue(options.exists ?? false),
      create: jest.fn().mockResolvedValue(created),
      findById: jest.fn().mockResolvedValue(options.findById ?? null),
      deleteOne: jest.fn().mockResolvedValue({}),
    };
    return {
      service: new ExpenseCategoriesService(model as never),
      model,
      created,
    };
  };

  it('membuat kategori pengeluaran dengan aturan budget PER_EVENT', async () => {
    const { service, model, created } = setup();

    const result = await service.create({
      name: '  Transport  ',
      icon: 'car',
      colorCode: '#0284c7',
      isMandatoryEventCost: true,
      budgetType: 'PER_EVENT',
      defaultBudgetValue: 150000,
    });

    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Transport',
        icon: 'car',
        colorCode: '#0284c7',
        isMandatoryEventCost: true,
        budgetType: 'PER_EVENT',
        defaultBudgetValue: 150000,
        isActive: true,
      }),
    );
    expect(result).toMatchObject({
      id: created._id.toString(),
      name: 'Transport',
      budgetType: 'PER_EVENT',
      defaultBudgetValue: 150000,
    });
  });

  it('mengenolkan defaultBudgetValue saat budgetType NONE', async () => {
    const { service, model } = setup();

    await service.create({
      name: 'Dana Tak Terduga',
      budgetType: 'NONE',
      defaultBudgetValue: 500000,
    });

    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({
        budgetType: 'NONE',
        defaultBudgetValue: 0,
      }),
    );
  });

  it('menolak persentase budget lebih dari 100%', async () => {
    const { service } = setup();

    await expect(
      service.create({
        name: 'Sedekah',
        budgetType: 'PERCENTAGE',
        defaultBudgetValue: 120,
      }),
    ).rejects.toThrow('maksimal 100%');
  });

  it('memfilter list berdasarkan budgetType, activeOnly, dan mandatoryOnly', async () => {
    const { service, model } = setup();

    await service.list({
      budgetType: 'PER_EVENT',
      activeOnly: 'true',
      mandatoryOnly: 'true',
    });

    expect(model.find).toHaveBeenCalledWith({
      budgetType: 'PER_EVENT',
      isActive: true,
      isMandatoryEventCost: true,
    });
  });

  it('menolak nama kategori yang sudah ada', async () => {
    const { service } = setup({ exists: true });

    await expect(service.create({ name: 'Transport' })).rejects.toThrow(
      'sudah ada',
    );
  });
});
