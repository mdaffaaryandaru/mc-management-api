import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Audit } from '../../common/decorators/audit.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { avatarUploadOptions } from '../../common/utils/avatar.util';
import { AuthService } from './auth.service';
import { ChangePasswordDto, LoginDto } from './dtos/auth.dto';
import { UpdateProfileDto } from './dtos/update-profile.dto';
import type { AuthUser } from './interfaces/auth-user.interface';

const REFRESH_COOKIE = 'kosjuragan_refresh';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = req.ip || '127.0.0.1';

    const { accessToken, refreshToken, expiresIn, user } =
      await this.authService.login(dto, ip);

    res.cookie(REFRESH_COOKIE, refreshToken, this.authService.cookieOptions());

    return {
      data: {
        accessToken,
        refreshToken,
        expiresIn,
        user,
      },
    };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body?: { refreshToken?: string },
  ) {
    const rawToken =
      (req.cookies?.[REFRESH_COOKIE] as string | undefined) ||
      body?.refreshToken ||
      (req.headers['x-refresh-token'] as string | undefined);
    const { accessToken, refreshToken, expiresIn, user } =
      await this.authService.refresh(rawToken);

    res.cookie(REFRESH_COOKIE, refreshToken, this.authService.cookieOptions());

    return {
      data: {
        accessToken,
        refreshToken,
        expiresIn,
        user,
      },
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body?: { refreshToken?: string },
  ) {
    const rawToken =
      (req.cookies?.[REFRESH_COOKIE] as string | undefined) ||
      body?.refreshToken ||
      (req.headers['x-refresh-token'] as string | undefined);
    const result = await this.authService.logout(rawToken);

    res.clearCookie(REFRESH_COOKIE, {
      ...this.authService.cookieOptions(),
      maxAge: 0,
    });

    return { data: result };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return { data: user };
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  @Audit('Ubah profil', 'Profil')
  async updateProfile(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return { data: await this.authService.updateProfile(user.id, dto) };
  }

  @Post('profile/avatar')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file', avatarUploadOptions))
  @Audit('Ubah foto profil', 'Profil')
  async uploadAvatar(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file)
      throw new BadRequestException('File foto profil wajib diunggah.');
    return {
      data: await this.authService.updateAvatar(user.id, file.filename),
    };
  }

  @Patch('password')
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.changePassword(user.id, dto);
    res.clearCookie(REFRESH_COOKIE, {
      ...this.authService.cookieOptions(),
      maxAge: 0,
    });
    return { data: result };
  }
}
