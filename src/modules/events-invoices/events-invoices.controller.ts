import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import {
  AddPaymentLogDto,
  CreateEventInvoiceDto,
  NextInvoiceNumberQueryDto,
  QueryEventInvoiceDto,
  SendInvoiceWhatsappDto,
  UpdateEventInvoiceDto,
} from './dtos/event-invoice.dto';
import { EventsInvoicesService } from './events-invoices.service';

@Controller('events-invoices')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EventsInvoicesController {
  constructor(
    private readonly eventsInvoicesService: EventsInvoicesService,
    private readonly whatsappService: WhatsappService,
  ) {}

  @Get('next-number')
  @RequirePermission('events_invoices.read')
  async nextNumber(@Query() query: NextInvoiceNumberQueryDto) {
    return {
      data: {
        invoiceNumber:
          await this.eventsInvoicesService.generateNextInvoiceNumber(
            query.invoiceDate,
          ),
      },
    };
  }

  @Get()
  @RequirePermission('events_invoices.read')
  async list(
    @Query() query: QueryEventInvoiceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.eventsInvoicesService.list(query, user) };
  }

  @Get(':id')
  @RequirePermission('events_invoices.read')
  async findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return { data: await this.eventsInvoicesService.findOne(id, user) };
  }

  @Post()
  @RequirePermission('events_invoices.create')
  @Audit('Buat Event & Invoice', 'Event & Invoice')
  async create(
    @Body() dto: CreateEventInvoiceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.eventsInvoicesService.create(dto, user) };
  }

  @Post(':id/send-whatsapp')
  @RequirePermission('events_invoices.read')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  @Audit('Kirim Invoice & PDF via WhatsApp', 'Event & Invoice')
  async sendWhatsapp(
    @Param('id') id: string,
    @Body() dto: SendInvoiceWhatsappDto,
    @CurrentUser() user: AuthUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('File PDF invoice wajib dilampirkan.');
    }

    const isPdfMime = file.mimetype === 'application/pdf';
    const hasPdfExt = file.originalname?.toLowerCase().endsWith('.pdf');
    if (!isPdfMime && !hasPdfExt) {
      throw new BadRequestException('Lampiran harus berupa file PDF (.pdf).');
    }

    const invoice = await this.eventsInvoicesService.findOne(id, user);
    const targetPhone = dto.phone?.trim() || invoice.clientPhone;
    const rawFilename =
      dto.filename?.trim() ||
      file.originalname?.trim() ||
      `Invoice-${invoice.invoiceNumber.replace(/\//g, '-')}.pdf`;
    const filename = rawFilename.toLowerCase().endsWith('.pdf')
      ? rawFilename
      : `${rawFilename}.pdf`;

    const result = await this.whatsappService.sendDocument({
      phone: targetPhone,
      buffer: file.buffer,
      filename,
      mimetype: 'application/pdf',
      caption: dto.message?.trim() || undefined,
    });

    return { data: result };
  }

  @Patch(':id')
  @RequirePermission('events_invoices.update')
  @Audit('Ubah Event & Invoice', 'Event & Invoice')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateEventInvoiceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.eventsInvoicesService.update(id, dto, user) };
  }

  @Post(':id/payments')
  @RequirePermission('events_invoices.update')
  @Audit('Catat pembayaran invoice', 'Event & Invoice')
  async addPayment(
    @Param('id') id: string,
    @Body() dto: AddPaymentLogDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { data: await this.eventsInvoicesService.addPayment(id, dto, user) };
  }

  @Delete(':id/payments/:paymentId')
  @RequirePermission('events_invoices.update')
  @Audit('Hapus log pembayaran invoice', 'Event & Invoice')
  async removePayment(
    @Param('id') id: string,
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return {
      data: await this.eventsInvoicesService.removePayment(id, paymentId, user),
    };
  }

  @Delete(':id')
  @RequirePermission('events_invoices.delete')
  @Audit('Hapus Event & Invoice', 'Event & Invoice')
  async remove(@Param('id') id: string) {
    return { data: await this.eventsInvoicesService.remove(id) };
  }
}
