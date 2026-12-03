import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import {
  DashboardSummaryQueryDto,
  UpdateDashboardTodoDto,
} from './dtos/dashboard.dto';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  async getSummary(
    @Query() query: DashboardSummaryQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.dashboardService.getSummary(query, user) };
  }

  @Patch('todos/:eventId')
  @Audit('Perbarui status tugas H-1/H+1', 'Dashboard')
  async updateTodoState(
    @Param('eventId') eventId: string,
    @Body() dto: UpdateDashboardTodoDto,
  ) {
    return {
      data: await this.dashboardService.updateTodoState(eventId, dto),
    };
  }
}
