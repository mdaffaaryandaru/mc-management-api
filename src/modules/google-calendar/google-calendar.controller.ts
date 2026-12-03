import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import {
  GoogleCalendarAuthUrlQueryDto,
  UpdateGoogleCalendarSettingsDto,
} from './dtos/google-calendar.dto';
import { GoogleCalendarService } from './google-calendar.service';

function extractRequestBaseUrl(req: Request): string {
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' && protoHeader.trim()
      ? protoHeader.split(',')[0].trim()
      : req.protocol || 'http';
  const host = req.get('host');
  if (!host) return '';
  return `${proto}://${host}`;
}

@Controller('google-calendar')
export class GoogleCalendarController {
  constructor(private readonly googleCalendarService: GoogleCalendarService) {}

  @Get('status')
  @UseGuards(JwtAuthGuard)
  async getStatus(@CurrentUser() user: AuthUser, @Req() req: Request) {
    return {
      data: await this.googleCalendarService.getStatus(
        user.id,
        extractRequestBaseUrl(req),
      ),
    };
  }

  @Get('auth-url')
  @UseGuards(JwtAuthGuard)
  @Audit('Minta tautan OAuth Google Calendar', 'Google Calendar')
  getAuthUrl(
    @CurrentUser() user: AuthUser,
    @Query() query: GoogleCalendarAuthUrlQueryDto,
    @Req() req: Request,
  ) {
    return {
      data: this.googleCalendarService.createAuthUrl(
        user.id,
        query,
        extractRequestBaseUrl(req),
      ),
    };
  }

  /**
   * Redirect callback dari Google OAuth 2.0.
   * Keamanan dijaga oleh `state` bertanda tangan HMAC-SHA256 dan batas waktu 10 menit.
   */
  @Get('callback')
  async handleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { redirectUrl } =
      await this.googleCalendarService.handleOAuthCallback(
        { code, state, error },
        extractRequestBaseUrl(req),
      );
    return res.redirect(redirectUrl);
  }

  @Get('calendars')
  @UseGuards(JwtAuthGuard)
  async listCalendars(@CurrentUser() user: AuthUser) {
    return {
      data: await this.googleCalendarService.listUserCalendars(user.id),
    };
  }

  @Patch('settings')
  @UseGuards(JwtAuthGuard)
  @Audit('Ubah pengaturan sinkronisasi Google Calendar', 'Google Calendar')
  async updateSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateGoogleCalendarSettingsDto,
  ) {
    return {
      data: await this.googleCalendarService.updateSettings(user.id, dto),
    };
  }

  @Post('sync')
  @UseGuards(JwtAuthGuard)
  @Audit('Sinkronkan jadwal ke Google Calendar', 'Google Calendar')
  async syncNow(@CurrentUser() user: AuthUser) {
    return {
      data: await this.googleCalendarService.syncAllEventsForUser(user.id),
    };
  }

  @Post('disconnect')
  @UseGuards(JwtAuthGuard)
  @Audit('Putuskan koneksi Google Calendar', 'Google Calendar')
  async disconnect(@CurrentUser() user: AuthUser) {
    return {
      data: await this.googleCalendarService.disconnect(user.id),
    };
  }
}
