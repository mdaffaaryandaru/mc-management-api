import { Logger } from '@nestjs/common';
import { Model } from 'mongoose';
import {
  IncomeCategory,
  IncomeCategoryDocument,
} from '../../../modules/income-categories/entities/income-category.entity';

export const DEFAULT_INCOME_CATEGORIES: ReadonlyArray<IncomeCategory> = [
  {
    name: 'MC',
    colorCode: '#e11d48',
    isSystemDefault: true,
    isActive: true,
  },
];

/**
 * Seeder kategori pemasukan default sistem (PRD §4.3):
 * Hanya memastikan kategori `MC` (`isSystemDefault: true`) tersedia karena terikat dengan sistem Invoice.
 */
export async function seedIncomeCategories(
  incomeCategoryModel: Model<IncomeCategoryDocument>,
  logger?: Logger,
): Promise<boolean> {
  const exists = await incomeCategoryModel.exists({
    $or: [{ isSystemDefault: true }, { name: 'MC' }],
  });
  if (exists) {
    return false;
  }

  await incomeCategoryModel.insertMany(DEFAULT_INCOME_CATEGORIES, {
    ordered: false,
  });
  logger?.log('Seed kategori pemasukan default (MC) berhasil dijalankan.');
  return true;
}
