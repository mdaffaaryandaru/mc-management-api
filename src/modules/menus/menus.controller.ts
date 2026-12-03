import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import {
  CreateMenuDto,
  CreateMenuGroupDto,
  ReorderMenusDto,
  UpdateMenuDto,
  UpdateMenuGroupDto,
} from './dtos/menu.dto';
import { MenusService } from './menus.service';

@Controller('menus')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MenusController {
  constructor(private readonly menusService: MenusService) {}

  @Get('groups')
  async getGroups() {
    return { data: await this.menusService.listGroups() };
  }

  @Post('groups')
  @RequirePermission('a_menus.create')
  @Audit('Tambah grup menu', 'Administrator')
  async createGroup(@Body() dto: CreateMenuGroupDto) {
    return { data: await this.menusService.createGroup(dto) };
  }

  @Patch('groups/:key')
  @RequirePermission('a_menus.update')
  @Audit('Ubah grup menu', 'Administrator')
  async updateGroup(
    @Param('key') key: string,
    @Body() dto: UpdateMenuGroupDto,
  ) {
    return { data: await this.menusService.updateGroup(key, dto) };
  }

  @Patch('reorder')
  @RequirePermission('a_menus.update')
  @Audit('Atur urutan menu dan grup', 'Administrator')
  async reorderMenus(@Body() dto: ReorderMenusDto) {
    return { data: await this.menusService.reorder(dto) };
  }

  @Get('all')
  @RequirePermission('a_menus.read')
  async getAllMenus() {
    const menus = await this.menusService.findAll();
    return { data: menus };
  }

  @Get()
  async getMyMenus(@CurrentUser() user: AuthUser) {
    const menus = await this.menusService.listForUser(user);
    return { data: menus };
  }

  @Post()
  @RequirePermission('a_menus.create')
  @Audit('Tambah menu', 'Administrator')
  async createMenu(@Body() dto: CreateMenuDto) {
    const created = await this.menusService.create(dto);
    return { data: created };
  }

  @Patch(':id')
  @RequirePermission('a_menus.update')
  @Audit('Ubah label menu', 'Administrator')
  async updateMenu(@Param('id') id: string, @Body() dto: UpdateMenuDto) {
    const updated = await this.menusService.update(id, dto);
    return { data: updated };
  }

  @Delete(':id')
  @RequirePermission('a_menus.delete')
  @Audit('Hapus menu', 'Administrator')
  async removeMenu(@Param('id') id: string) {
    return { data: await this.menusService.remove(id) };
  }
}
