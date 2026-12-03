import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  CreateMessageTemplateDto,
  QueryMessageTemplateDto,
  UpdateMessageTemplateDto,
} from './dtos/message-template.dto';
import {
  MessageTemplate,
  MessageTemplateDocument,
  type MessageTemplateType,
} from './entities/message-template.entity';

const DEFAULT_TYPE: MessageTemplateType = 'REMINDER_H_MINUS_1';

@Injectable()
export class MessageTemplatesService {
  constructor(
    @InjectModel(MessageTemplate.name)
    private readonly templateModel: Model<MessageTemplateDocument>,
  ) {}

  async list(query?: QueryMessageTemplateDto) {
    const filter: Record<string, unknown> = {};
    if (query?.type) filter.type = query.type;
    if (query?.activeOnly === 'true') filter.isActive = true;

    const templates = await this.templateModel
      .find(filter)
      .sort({ isActive: -1, type: 1, title: 1 })
      .lean();
    return templates.map((item) => this.toResponse(item));
  }

  async create(dto: CreateMessageTemplateDto) {
    const title = dto.title.trim();
    await this.assertTitleAvailable(title);

    const created = await this.templateModel.create({
      type: dto.type ?? DEFAULT_TYPE,
      title,
      content: dto.content.trim(),
      isActive: dto.isActive ?? true,
    });

    return this.toResponse(created);
  }

  async update(id: string, dto: UpdateMessageTemplateDto) {
    const template = await this.findByIdOrFail(id);

    if (dto.title !== undefined && dto.title.trim() !== template.title) {
      const title = dto.title.trim();
      await this.assertTitleAvailable(title, id);
      template.title = title;
    }
    if (dto.type !== undefined) template.type = dto.type;
    if (dto.content !== undefined) template.content = dto.content.trim();
    if (dto.isActive !== undefined) template.isActive = dto.isActive;

    await template.save();
    return this.toResponse(template);
  }

  async remove(id: string) {
    const template = await this.findByIdOrFail(id);
    await this.templateModel.deleteOne({ _id: template._id });
    return { success: true };
  }

  private async findByIdOrFail(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Template pesan tidak ditemukan.');
    }
    const template = await this.templateModel.findById(id);
    if (!template) {
      throw new NotFoundException('Template pesan tidak ditemukan.');
    }
    return template;
  }

  private async assertTitleAvailable(title: string, excludeId?: string) {
    const filter: Record<string, unknown> = { title };
    if (excludeId) filter._id = { $ne: excludeId };
    if (await this.templateModel.exists(filter)) {
      throw new BadRequestException(`Template "${title}" sudah ada.`);
    }
  }

  private toResponse(template: MessageTemplate & { _id: Types.ObjectId }) {
    return {
      id: template._id.toString(),
      type: template.type,
      title: template.title,
      content: template.content,
      isActive: template.isActive,
    };
  }
}
