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
  CreateBankAccountDto,
  QueryBankAccountDto,
  UpdateBankAccountDto,
} from './dtos/bank-account.dto';
import { BankAccountsService } from './bank-accounts.service';

@Controller('bank-accounts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class BankAccountsController {
  constructor(private readonly bankAccountsService: BankAccountsService) {}

  @Get()
  @RequirePermission('bank_accounts.read')
  async list(@Query() query: QueryBankAccountDto) {
    return { data: await this.bankAccountsService.list(query) };
  }

  @Post()
  @RequirePermission('bank_accounts.create')
  @Audit('Tambah rekening bank', 'Master Data')
  async create(@Body() dto: CreateBankAccountDto) {
    return { data: await this.bankAccountsService.create(dto) };
  }

  @Patch(':id')
  @RequirePermission('bank_accounts.update')
  @Audit('Ubah rekening bank', 'Master Data')
  async update(@Param('id') id: string, @Body() dto: UpdateBankAccountDto) {
    return { data: await this.bankAccountsService.update(id, dto) };
  }

  @Delete(':id')
  @RequirePermission('bank_accounts.delete')
  @Audit('Hapus rekening bank', 'Master Data')
  async remove(@Param('id') id: string) {
    return { data: await this.bankAccountsService.remove(id) };
  }
}
