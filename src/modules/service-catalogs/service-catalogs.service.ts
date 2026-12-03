import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  CreateServiceCatalogDto,
  QueryServiceCatalogDto,
  UpdateServiceCatalogDto,
} from './dtos/service-catalog.dto';
import {
  ServiceCatalog,
  ServiceCatalogDocument,
  type ServiceCatalogType,
} from './entities/service-catalog.entity';

const DEFAULT_TYPE: ServiceCatalogType = 'MAIN_PACKAGE';

@Injectable()
export class ServiceCatalogsService {
  constructor(
    @InjectModel(ServiceCatalog.name)
    private readonly catalogModel: Model<ServiceCatalogDocument>,
  ) {}

  async list(query?: QueryServiceCatalogDto) {
    const filter: Record<string, unknown> = {};
    if (query?.type) filter.type = query.type;
    if (query?.activeOnly === 'true') filter.isActive = true;

    const items = await this.catalogModel
      .find(filter)
      .sort({ isActive: -1, type: 1, name: 1 })
      .lean();
    return items.map((item) => this.toResponse(item));
  }

  async create(dto: CreateServiceCatalogDto) {
    const name = dto.name.trim();
    await this.assertNameAvailable(name);

    const created = await this.catalogModel.create({
      name,
      type: dto.type ?? DEFAULT_TYPE,
      defaultPrice: dto.defaultPrice,
      description: dto.description?.trim() ?? '',
      isActive: dto.isActive ?? true,
    });

    return this.toResponse(created);
  }

  async update(id: string, dto: UpdateServiceCatalogDto) {
    const item = await this.findByIdOrFail(id);

    if (dto.name !== undefined && dto.name.trim() !== item.name) {
      const name = dto.name.trim();
      await this.assertNameAvailable(name, id);
      item.name = name;
    }
    if (dto.type !== undefined) item.type = dto.type;
    if (dto.defaultPrice !== undefined) item.defaultPrice = dto.defaultPrice;
    if (dto.description !== undefined)
      item.description = dto.description.trim();
    if (dto.isActive !== undefined) item.isActive = dto.isActive;

    await item.save();
    return this.toResponse(item);
  }

  async remove(id: string) {
    const item = await this.findByIdOrFail(id);
    await this.catalogModel.deleteOne({ _id: item._id });
    return { success: true };
  }

  private async findByIdOrFail(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Layanan tidak ditemukan.');
    }
    const item = await this.catalogModel.findById(id);
    if (!item) {
      throw new NotFoundException('Layanan tidak ditemukan.');
    }
    return item;
  }

  private async assertNameAvailable(name: string, excludeId?: string) {
    const filter: Record<string, unknown> = { name };
    if (excludeId) filter._id = { $ne: excludeId };
    if (await this.catalogModel.exists(filter)) {
      throw new BadRequestException(`Layanan "${name}" sudah ada.`);
    }
  }

  private toResponse(item: ServiceCatalog & { _id: Types.ObjectId }) {
    return {
      id: item._id.toString(),
      name: item.name,
      type: item.type,
      defaultPrice: item.defaultPrice,
      description: item.description,
      isActive: item.isActive,
    };
  }
}
