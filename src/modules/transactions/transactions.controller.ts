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
  CreateTransactionDto,
  QueryTransactionDto,
  UpdateTransactionDto,
} from './dtos/transaction.dto';
import { TransactionsService } from './transactions.service';

@Controller('transactions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  @RequirePermission('finance.read')
  async list(@Query() query: QueryTransactionDto) {
    return { data: await this.transactionsService.list(query) };
  }

  @Get(':id')
  @RequirePermission('finance.read')
  async findOne(@Param('id') id: string) {
    return { data: await this.transactionsService.findOne(id) };
  }

  @Post()
  @RequirePermission('finance.create')
  @Audit('Catat transaksi keuangan', 'Manajemen Keuangan')
  async create(@Body() dto: CreateTransactionDto) {
    return { data: await this.transactionsService.create(dto) };
  }

  @Patch(':id')
  @RequirePermission('finance.update')
  @Audit('Ubah transaksi keuangan', 'Manajemen Keuangan')
  async update(@Param('id') id: string, @Body() dto: UpdateTransactionDto) {
    return { data: await this.transactionsService.update(id, dto) };
  }

  @Delete(':id')
  @RequirePermission('finance.delete')
  @Audit('Hapus transaksi keuangan', 'Manajemen Keuangan')
  async remove(@Param('id') id: string) {
    return { data: await this.transactionsService.remove(id) };
  }
}
