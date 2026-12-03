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
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Audit } from '../../common/decorators/audit.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CreateUserDto } from './dtos/create-user.dto';
import { QueryUserDto } from './dtos/query-user.dto';
import { ResetPasswordDto, UpdateUserDto } from './dtos/update-user.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermission('a_users.read')
  async list(@Query() query: QueryUserDto, @CurrentUser() user: AuthUser) {
    const result = await this.usersService.list(query, user);
    return { data: result.items, meta: result.meta };
  }

  /** Pilihan role di form user (juragan: hanya admin & user). */
  @Get('roles')
  @RequirePermission('a_users.read')
  async roles(@CurrentUser() user: AuthUser) {
    return { data: await this.usersService.assignableRoles(user) };
  }

  @Post()
  @RequirePermission('a_users.create')
  @Audit('Tambah user', 'Administrator')
  async create(@Body() dto: CreateUserDto) {
    return { data: await this.usersService.create(dto) };
  }

  @Get(':id')
  @RequirePermission('a_users.read')
  async findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return { data: await this.usersService.findById(id, user) };
  }

  @Patch(':id')
  @RequirePermission('a_users.update')
  @Audit('Ubah user', 'Administrator')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.usersService.update(id, dto, user) };
  }

  @Patch(':id/password')
  @RequirePermission('a_users.update')
  @Audit('Reset password user', 'Administrator')
  async resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.usersService.resetPassword(id, dto, user) };
  }

  @Delete(':id')
  @RequirePermission('a_users.delete')
  @Audit('Hapus user', 'Administrator')
  async remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return { data: await this.usersService.remove(id, user.id, user) };
  }
}
