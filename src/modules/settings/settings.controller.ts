import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { UpdateBrandingDto } from './dtos/branding.dto';
import { SettingsService } from './settings.service';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('branding/public')
  async getPublicBranding() {
    return { data: await this.settingsService.getBranding() };
  }

  @Get('branding')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('a_branding.read')
  async getBranding() {
    return { data: await this.settingsService.getBranding() };
  }

  @Patch('branding')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('a_branding.update')
  @Audit('Ubah branding', 'Administrator')
  async updateBranding(
    @Body() dto: UpdateBrandingDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.settingsService.updateBranding(dto, user.id) };
  }
}
