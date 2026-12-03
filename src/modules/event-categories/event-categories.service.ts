import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  CreateEventCategoryDto,
  UpdateEventCategoryDto,
} from './dtos/event-category.dto';
import {
  EventCategory,
  EventCategoryDocument,
} from './entities/event-category.entity';

const DEFAULT_COLOR = '#6366f1';
const DEFAULT_DURATION_HOURS = 2;

@Injectable()
export class EventCategoriesService {
  constructor(
    @InjectModel(EventCategory.name)
    private readonly categoryModel: Model<EventCategoryDocument>,
  ) {}

  async list() {
    const categories = await this.categoryModel
      .find()
      .sort({ isActive: -1, name: 1 })
      .lean();
    return categories.map((c) => this.toResponse(c));
  }

  async create(dto: CreateEventCategoryDto) {
    const name = dto.name.trim();
    await this.assertNameAvailable(name);

    const created = await this.categoryModel.create({
      name,
      colorCode: dto.colorCode ?? DEFAULT_COLOR,
      defaultDurationHours: dto.defaultDurationHours ?? DEFAULT_DURATION_HOURS,
      isActive: dto.isActive ?? true,
    });

    return this.toResponse(created);
  }

  async update(id: string, dto: UpdateEventCategoryDto) {
    const category = await this.findByIdOrFail(id);

    if (dto.name !== undefined && dto.name.trim() !== category.name) {
      const name = dto.name.trim();
      await this.assertNameAvailable(name, id);
      category.name = name;
    }
    if (dto.colorCode !== undefined) category.colorCode = dto.colorCode;
    if (dto.defaultDurationHours !== undefined)
      category.defaultDurationHours = dto.defaultDurationHours;
    if (dto.isActive !== undefined) category.isActive = dto.isActive;

    await category.save();
    return this.toResponse(category);
  }

  async remove(id: string) {
    const category = await this.findByIdOrFail(id);
    await this.categoryModel.deleteOne({ _id: category._id });
    return { success: true };
  }

  private async findByIdOrFail(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Kategori acara tidak ditemukan.');
    }
    const category = await this.categoryModel.findById(id);
    if (!category) {
      throw new NotFoundException('Kategori acara tidak ditemukan.');
    }
    return category;
  }

  private async assertNameAvailable(name: string, excludeId?: string) {
    const filter: Record<string, unknown> = { name };
    if (excludeId) filter._id = { $ne: excludeId };
    if (await this.categoryModel.exists(filter)) {
      throw new BadRequestException(`Kategori acara "${name}" sudah ada.`);
    }
  }

  private toResponse(category: EventCategory & { _id: Types.ObjectId }) {
    return {
      id: category._id.toString(),
      name: category.name,
      colorCode: category.colorCode,
      defaultDurationHours: category.defaultDurationHours,
      isActive: category.isActive,
    };
  }
}
