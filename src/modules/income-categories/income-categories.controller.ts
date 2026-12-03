import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Audit } from '../../common/decorators/audit.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  CreateIncomeCategoryDto,
  QueryIncomeCategoryDto,
  UpdateIncomeCategoryDto,
} from './dtos/income-category.dto';
import { IncomeCategoriesService } from './income-categories.service';

@Controller('income-categories')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class IncomeCategoriesController {
  constructor(
    private readonly incomeCategoriesService: IncomeCategoriesService,
  ) {}

  @Get()
  @RequirePermission('income_categories.read')
  async list(@Query() query: QueryIncomeCategoryDto) {
    return { data: await this.incomeCategoriesService.list(query) };
  }

  @Post()
  @RequirePermission('income_categories.create')
  @Audit('Tambah kategori pemasukan', 'Master Data')
  async create(@Body() dto: CreateIncomeCategoryDto) {
    return { data: await this.incomeCategoriesService.create(dto) };
  }

  @Patch(':id')
  @RequirePermission('income_categories.update')
  @Audit('Ubah kategori pemasukan', 'Master Data')
  async update(@Param('id') id: string, @Body() dto: UpdateIncomeCategoryDto) {
    return { data: await this.incomeCategoriesService.update(id, dto) };
  }

  @Delete(':id')
  @RequirePermission('income_categories.delete')
  @Audit('Hapus kategori pemasukan', 'Master Data')
  async remove(@Param('id') id: string) {
    return { data: await this.incomeCategoriesService.remove(id) };
  }
}
