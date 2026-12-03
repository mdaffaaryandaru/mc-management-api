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
  CreateExpenseCategoryDto,
  QueryExpenseCategoryDto,
  UpdateExpenseCategoryDto,
} from './dtos/expense-category.dto';
import { ExpenseCategoriesService } from './expense-categories.service';

@Controller('expense-categories')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ExpenseCategoriesController {
  constructor(
    private readonly expenseCategoriesService: ExpenseCategoriesService,
  ) {}

  @Get()
  @RequirePermission('expense_categories.read')
  async list(@Query() query: QueryExpenseCategoryDto) {
    return { data: await this.expenseCategoriesService.list(query) };
  }

  @Post()
  @RequirePermission('expense_categories.create')
  @Audit('Tambah kategori pengeluaran', 'Master Data')
  async create(@Body() dto: CreateExpenseCategoryDto) {
    return { data: await this.expenseCategoriesService.create(dto) };
  }

  @Patch(':id')
  @RequirePermission('expense_categories.update')
  @Audit('Ubah kategori pengeluaran', 'Master Data')
  async update(@Param('id') id: string, @Body() dto: UpdateExpenseCategoryDto) {
    return { data: await this.expenseCategoriesService.update(id, dto) };
  }

  @Delete(':id')
  @RequirePermission('expense_categories.delete')
  @Audit('Hapus kategori pengeluaran', 'Master Data')
  async remove(@Param('id') id: string) {
    return { data: await this.expenseCategoriesService.remove(id) };
  }
}
