import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  CreateExpenseCategoryDto,
  QueryExpenseCategoryDto,
  UpdateExpenseCategoryDto,
} from './dtos/expense-category.dto';
import {
  ExpenseCategory,
  ExpenseCategoryDocument,
  type ExpenseBudgetType,
} from './entities/expense-category.entity';

const DEFAULT_ICON = 'wallet';
const DEFAULT_COLOR = '#e11d48';
const DEFAULT_BUDGET_TYPE: ExpenseBudgetType = 'NONE';

@Injectable()
export class ExpenseCategoriesService {
  constructor(
    @InjectModel(ExpenseCategory.name)
    private readonly categoryModel: Model<ExpenseCategoryDocument>,
  ) {}

  async list(query?: QueryExpenseCategoryDto) {
    const filter: Record<string, unknown> = {};
    if (query?.budgetType) filter.budgetType = query.budgetType;
    if (query?.activeOnly === 'true') filter.isActive = true;
    if (query?.mandatoryOnly === 'true') filter.isMandatoryEventCost = true;

    const items = await this.categoryModel
      .find(filter)
      .sort({ isActive: -1, isMandatoryEventCost: -1, name: 1 })
      .lean();
    return items.map((item) => this.toResponse(item));
  }

  async create(dto: CreateExpenseCategoryDto) {
    const name = dto.name.trim();
    await this.assertNameAvailable(name);

    const budgetType = dto.budgetType ?? DEFAULT_BUDGET_TYPE;
    const defaultBudgetValue = this.resolveBudgetValue(
      budgetType,
      dto.defaultBudgetValue ?? 0,
    );

    const created = await this.categoryModel.create({
      name,
      icon: dto.icon?.trim() || DEFAULT_ICON,
      colorCode: dto.colorCode ?? DEFAULT_COLOR,
      isMandatoryEventCost: dto.isMandatoryEventCost ?? false,
      budgetType,
      defaultBudgetValue,
      isActive: dto.isActive ?? true,
    });

    return this.toResponse(created);
  }

  async update(id: string, dto: UpdateExpenseCategoryDto) {
    const category = await this.findByIdOrFail(id);

    if (dto.name !== undefined && dto.name.trim() !== category.name) {
      const name = dto.name.trim();
      await this.assertNameAvailable(name, id);
      category.name = name;
    }
    if (dto.icon !== undefined) {
      category.icon = dto.icon.trim() || DEFAULT_ICON;
    }
    if (dto.colorCode !== undefined) category.colorCode = dto.colorCode;
    if (dto.isMandatoryEventCost !== undefined) {
      category.isMandatoryEventCost = dto.isMandatoryEventCost;
    }
    if (dto.isActive !== undefined) category.isActive = dto.isActive;

    const nextBudgetType = dto.budgetType ?? category.budgetType;
    const rawValue =
      dto.defaultBudgetValue !== undefined
        ? dto.defaultBudgetValue
        : category.defaultBudgetValue;
    category.budgetType = nextBudgetType;
    category.defaultBudgetValue = this.resolveBudgetValue(
      nextBudgetType,
      rawValue,
    );

    await category.save();
    return this.toResponse(category);
  }

  async remove(id: string) {
    const category = await this.findByIdOrFail(id);
    await this.categoryModel.deleteOne({ _id: category._id });
    return { success: true };
  }

  private resolveBudgetValue(budgetType: ExpenseBudgetType, value: number) {
    if (budgetType === 'NONE') return 0;
    if (budgetType === 'PERCENTAGE' && value > 100) {
      throw new BadRequestException('Persentase budget maksimal 100%.');
    }
    return value;
  }

  private async findByIdOrFail(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Kategori pengeluaran tidak ditemukan.');
    }
    const category = await this.categoryModel.findById(id);
    if (!category) {
      throw new NotFoundException('Kategori pengeluaran tidak ditemukan.');
    }
    return category;
  }

  private async assertNameAvailable(name: string, excludeId?: string) {
    const filter: Record<string, unknown> = { name };
    if (excludeId) filter._id = { $ne: excludeId };
    if (await this.categoryModel.exists(filter)) {
      throw new BadRequestException(
        `Kategori pengeluaran "${name}" sudah ada.`,
      );
    }
  }

  private toResponse(category: ExpenseCategory & { _id: Types.ObjectId }) {
    return {
      id: category._id.toString(),
      name: category.name,
      icon: category.icon,
      colorCode: category.colorCode,
      isMandatoryEventCost: category.isMandatoryEventCost,
      budgetType: category.budgetType,
      defaultBudgetValue: category.defaultBudgetValue,
      isActive: category.isActive,
    };
  }
}
