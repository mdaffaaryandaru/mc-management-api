import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { QueryRegionDto } from './dtos/query-region.dto';
import { RegionsService } from './regions.service';

/**
 * Referensi wilayah bertingkat:
 *   GET /regions?level=2                  → semua provinsi
 *   GET /regions?level=3&parent=<idProv>  → kota/kabupaten di provinsi
 *   GET /regions?level=4&parent=<idKota>  → kecamatan
 *   GET /regions?q=bandung                → cari nama wilayah
 */
@Controller('regions')
@UseGuards(JwtAuthGuard)
export class RegionsController {
  constructor(private readonly regionsService: RegionsService) {}

  @Get()
  async list(@Query() query: QueryRegionDto) {
    const result = await this.regionsService.list(query);
    return { data: result.items, meta: result.meta };
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return { data: await this.regionsService.findOne(id) };
  }
}
