import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Audit } from '../../common/decorators/audit.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  DeleteBudgetOverrideQueryDto,
  FinanceBudgetsQueryDto,
  FinanceRecapQueryDto,
  FinanceSummaryQueryDto,
  UpsertBudgetOverrideDto,
} from './dtos/finance.dto';
import { FinanceService } from './finance.service';

@Controller('finance')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('summary')
  @RequirePermission('finance.read')
  async getSummary(@Query() query: FinanceSummaryQueryDto) {
    return { data: await this.financeService.getSummary(query) };
  }

  @Get('budgets')
  @RequirePermission('finance.read')
  async getMonthlyBudgets(@Query() query: FinanceBudgetsQueryDto) {
    return { data: await this.financeService.getMonthlyBudgets(query) };
  }

  @Post('budgets/override')
  @RequirePermission('finance.update')
  @Audit('Override budget bulanan', 'Manajemen Keuangan')
  async upsertBudgetOverride(@Body() dto: UpsertBudgetOverrideDto) {
    return { data: await this.financeService.upsertBudgetOverride(dto) };
  }

  @Delete('budgets/override')
  @RequirePermission('finance.update')
  @Audit('Reset override budget bulanan', 'Manajemen Keuangan')
  async removeBudgetOverride(@Query() query: DeleteBudgetOverrideQueryDto) {
    return { data: await this.financeService.removeBudgetOverride(query) };
  }

  @Get('recap')
  @RequirePermission('finance.read')
  async getCategoryRecap(@Query() query: FinanceRecapQueryDto) {
    return { data: await this.financeService.getCategoryRecap(query) };
  }
}
