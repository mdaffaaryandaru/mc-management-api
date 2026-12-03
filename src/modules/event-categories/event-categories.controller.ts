import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Audit } from '../../common/decorators/audit.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  CreateEventCategoryDto,
  UpdateEventCategoryDto,
} from './dtos/event-category.dto';
import { EventCategoriesService } from './event-categories.service';

@Controller('event-categories')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EventCategoriesController {
  constructor(
    private readonly eventCategoriesService: EventCategoriesService,
  ) {}

  @Get()
  @RequirePermission('event_categories.read')
  async list() {
    return { data: await this.eventCategoriesService.list() };
  }

  @Post()
  @RequirePermission('event_categories.create')
  @Audit('Tambah kategori acara', 'Master Data')
  async create(@Body() dto: CreateEventCategoryDto) {
    return { data: await this.eventCategoriesService.create(dto) };
  }

  @Patch(':id')
  @RequirePermission('event_categories.update')
  @Audit('Ubah kategori acara', 'Master Data')
  async update(@Param('id') id: string, @Body() dto: UpdateEventCategoryDto) {
    return { data: await this.eventCategoriesService.update(id, dto) };
  }

  @Delete(':id')
  @RequirePermission('event_categories.delete')
  @Audit('Hapus kategori acara', 'Master Data')
  async remove(@Param('id') id: string) {
    return { data: await this.eventCategoriesService.remove(id) };
  }
}
