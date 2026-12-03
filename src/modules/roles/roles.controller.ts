import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Audit } from '../../common/decorators/audit.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  CreateRoleDto,
  UpdatePermissionsDto,
  UpdateRoleDto,
} from './dtos/role.dto';
import { RolesService } from './roles.service';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get('permissions')
  @RequirePermission('a_permissions.read')
  async getPermissions() {
    return { data: await this.rolesService.catalog() };
  }

  @Get('roles')
  @RequirePermission('a_roles.read')
  async list() {
    return { data: await this.rolesService.list() };
  }

  @Post('roles')
  @RequirePermission('a_roles.create')
  @Audit('Tambah role', 'Administrator')
  async create(@Body() dto: CreateRoleDto) {
    return { data: await this.rolesService.create(dto) };
  }

  @Patch('roles/:id')
  @RequirePermission('a_roles.update')
  @Audit('Ubah role', 'Administrator')
  async update(@Param('id') id: string, @Body() dto: UpdateRoleDto) {
    return { data: await this.rolesService.update(id, dto) };
  }

  @Put('roles/:id/permissions')
  @RequirePermission('a_permissions.update')
  @Audit('Ubah permission', 'Administrator')
  async replacePermissions(
    @Param('id') id: string,
    @Body() dto: UpdatePermissionsDto,
  ) {
    return { data: await this.rolesService.replacePermissions(id, dto) };
  }

  @Delete('roles/:id')
  @RequirePermission('a_roles.delete')
  @Audit('Hapus role', 'Administrator')
  async remove(@Param('id') id: string) {
    return { data: await this.rolesService.remove(id) };
  }
}
