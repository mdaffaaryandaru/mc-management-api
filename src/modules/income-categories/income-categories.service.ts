import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  CreateIncomeCategoryDto,
  QueryIncomeCategoryDto,
  UpdateIncomeCategoryDto,
} from './dtos/income-category.dto';
import {
  IncomeCategory,
  IncomeCategoryDocument,
} from './entities/income-category.entity';

const DEFAULT_COLOR = '#0284c7';

@Injectable()
export class IncomeCategoriesService {
  constructor(
    @InjectModel(IncomeCategory.name)
    private readonly categoryModel: Model<IncomeCategoryDocument>,
  ) {}

  async list(query?: QueryIncomeCategoryDto) {
    const filter: Record<string, unknown> = {};
    if (query?.activeOnly === 'true') filter.isActive = true;

    const categories = await this.categoryModel
      .find(filter)
      .sort({ isSystemDefault: -1, isActive: -1, name: 1 })
      .lean();
    return categories.map((c) => this.toResponse(c));
  }

  async create(dto: CreateIncomeCategoryDto) {
    const name = dto.name.trim();
    await this.assertNameAvailable(name);

    const created = await this.categoryModel.create({
      name,
      colorCode: dto.colorCode ?? DEFAULT_COLOR,
      isSystemDefault: false,
      isActive: dto.isActive ?? true,
    });

    return this.toResponse(created);
  }

  async update(id: string, dto: UpdateIncomeCategoryDto) {
    const category = await this.findByIdOrFail(id);

    if (category.isSystemDefault) {
      if (dto.name !== undefined && dto.name.trim() !== category.name) {
        throw new BadRequestException(
          'Nama kategori sistem default tidak dapat diubah.',
        );
      }
      if (dto.isActive === false) {
        throw new BadRequestException(
          'Kategori sistem default harus tetap aktif karena terikat dengan sistem Invoice.',
        );
      }
    } else {
      if (dto.name !== undefined && dto.name.trim() !== category.name) {
        const name = dto.name.trim();
        await this.assertNameAvailable(name, id);
        category.name = name;
      }
      if (dto.isActive !== undefined) category.isActive = dto.isActive;
    }

    if (dto.colorCode !== undefined) category.colorCode = dto.colorCode;

    await category.save();
    return this.toResponse(category);
  }

  async remove(id: string) {
    const category = await this.findByIdOrFail(id);
    if (category.isSystemDefault) {
      throw new BadRequestException(
        'Kategori sistem default tidak dapat dihapus karena terikat dengan sistem Invoice.',
      );
    }

    await this.categoryModel.deleteOne({ _id: category._id });
    return { success: true };
  }

  private async findByIdOrFail(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Kategori pemasukan tidak ditemukan.');
    }
    const category = await this.categoryModel.findById(id);
    if (!category) {
      throw new NotFoundException('Kategori pemasukan tidak ditemukan.');
    }
    return category;
  }

  private async assertNameAvailable(name: string, excludeId?: string) {
    const filter: Record<string, unknown> = { name };
    if (excludeId) filter._id = { $ne: excludeId };
    if (await this.categoryModel.exists(filter)) {
      throw new BadRequestException(`Kategori pemasukan "${name}" sudah ada.`);
    }
  }

  private toResponse(category: IncomeCategory & { _id: Types.ObjectId }) {
    return {
      id: category._id.toString(),
      name: category.name,
      colorCode: category.colorCode,
      isSystemDefault: category.isSystemDefault,
      isActive: category.isActive,
    };
  }
}
