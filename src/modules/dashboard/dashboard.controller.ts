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
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import {
  CreateManualTodoDto,
  DashboardSummaryQueryDto,
  UpdateDashboardTodoDto,
  UpdateManualTodoDto,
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

  @Post('manual-todos')
  @Audit('Tambah catatan/to-do manual', 'Dashboard')
  async createManualTodo(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateManualTodoDto,
  ) {
    return {
      data: await this.dashboardService.createManualTodo(user.id, dto),
    };
  }

  @Patch('manual-todos/:id')
  @Audit('Perbarui catatan/to-do manual', 'Dashboard')
  async updateManualTodo(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateManualTodoDto,
  ) {
    return {
      data: await this.dashboardService.updateManualTodo(user.id, id, dto),
    };
  }

  @Delete('manual-todos/:id')
  @Audit('Hapus catatan/to-do manual', 'Dashboard')
  async deleteManualTodo(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return {
      data: await this.dashboardService.deleteManualTodo(user.id, id),
    };
  }
}
