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
  CreateServiceCatalogDto,
  QueryServiceCatalogDto,
  UpdateServiceCatalogDto,
} from './dtos/service-catalog.dto';
import { ServiceCatalogsService } from './service-catalogs.service';

@Controller('service-catalogs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ServiceCatalogsController {
  constructor(
    private readonly serviceCatalogsService: ServiceCatalogsService,
  ) {}

  @Get()
  @RequirePermission('service_catalogs.read')
  async list(@Query() query: QueryServiceCatalogDto) {
    return { data: await this.serviceCatalogsService.list(query) };
  }

  @Post()
  @RequirePermission('service_catalogs.create')
  @Audit('Tambah paket & layanan', 'Master Data')
  async create(@Body() dto: CreateServiceCatalogDto) {
    return { data: await this.serviceCatalogsService.create(dto) };
  }

  @Patch(':id')
  @RequirePermission('service_catalogs.update')
  @Audit('Ubah paket & layanan', 'Master Data')
  async update(@Param('id') id: string, @Body() dto: UpdateServiceCatalogDto) {
    return { data: await this.serviceCatalogsService.update(id, dto) };
  }

  @Delete(':id')
  @RequirePermission('service_catalogs.delete')
  @Audit('Hapus paket & layanan', 'Master Data')
  async remove(@Param('id') id: string) {
    return { data: await this.serviceCatalogsService.remove(id) };
  }
}
