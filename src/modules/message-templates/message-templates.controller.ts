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
  CreateMessageTemplateDto,
  QueryMessageTemplateDto,
  UpdateMessageTemplateDto,
} from './dtos/message-template.dto';
import { MessageTemplatesService } from './message-templates.service';

@Controller('message-templates')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MessageTemplatesController {
  constructor(
    private readonly messageTemplatesService: MessageTemplatesService,
  ) {}

  @Get()
  @RequirePermission('message_templates.read')
  async list(@Query() query: QueryMessageTemplateDto) {
    return { data: await this.messageTemplatesService.list(query) };
  }

  @Post()
  @RequirePermission('message_templates.create')
  @Audit('Tambah template pesan WA', 'Master Data')
  async create(@Body() dto: CreateMessageTemplateDto) {
    return { data: await this.messageTemplatesService.create(dto) };
  }

  @Patch(':id')
  @RequirePermission('message_templates.update')
  @Audit('Ubah template pesan WA', 'Master Data')
  async update(@Param('id') id: string, @Body() dto: UpdateMessageTemplateDto) {
    return { data: await this.messageTemplatesService.update(id, dto) };
  }

  @Delete(':id')
  @RequirePermission('message_templates.delete')
  @Audit('Hapus template pesan WA', 'Master Data')
  async remove(@Param('id') id: string) {
    return { data: await this.messageTemplatesService.remove(id) };
  }
}
