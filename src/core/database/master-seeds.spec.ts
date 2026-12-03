import {
  DEFAULT_INCOME_CATEGORIES,
  seedIncomeCategories,
} from './seeds/income-categories.seed';

describe('Master Data Seeders', () => {
  const makeModel = (exists: unknown) => ({
    exists: jest.fn().mockResolvedValue(exists),
    insertMany: jest.fn().mockResolvedValue([]),
  });

  it('seedIncomeCategories hanya mengisi kategori default MC bila belum ada', async () => {
    const model = makeModel(null);
    const seeded = await seedIncomeCategories(model as never);
    expect(seeded).toBe(true);
    expect(DEFAULT_INCOME_CATEGORIES).toHaveLength(1);
    expect(DEFAULT_INCOME_CATEGORIES[0]).toMatchObject({
      name: 'MC',
      isSystemDefault: true,
      isActive: true,
    });
    expect(model.insertMany).toHaveBeenCalledWith(DEFAULT_INCOME_CATEGORIES, {
      ordered: false,
    });
  });

  it('seedIncomeCategories melewati seed bila kategori default MC sudah ada', async () => {
    const model = makeModel({ _id: 'existing' });
    const seeded = await seedIncomeCategories(model as never);
    expect(seeded).toBe(false);
    expect(model.insertMany).not.toHaveBeenCalled();
  });
});
