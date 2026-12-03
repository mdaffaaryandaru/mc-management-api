import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Audit } from '../../common/decorators/audit.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  RequestPairingCodeDto,
  SendWhatsappTestDto,
} from './dtos/whatsapp.dto';
import { WhatsappService } from './whatsapp.service';

@Controller('whatsapp')
@UseGuards(JwtAuthGuard)
export class WhatsappController {
  constructor(private readonly whatsappService: WhatsappService) {}

  @Get('status')
  getStatus() {
    return { data: this.whatsappService.getStatus() };
  }

  @Post('connect')
  @Audit('Mulai koneksi & QR WhatsApp', 'WhatsApp')
  async connect() {
    return { data: await this.whatsappService.connect() };
  }

  @Post('pairing-code')
  @Audit('Minta kode pairing WhatsApp', 'WhatsApp')
  async requestPairingCode(@Body() dto: RequestPairingCodeDto) {
    return {
      data: await this.whatsappService.requestPairingCode(dto.phoneNumber),
    };
  }

  @Post('logout')
  @Audit('Putuskan sesi WhatsApp', 'WhatsApp')
  async logout() {
    return { data: await this.whatsappService.logout() };
  }

  @Post('test-send')
  @Audit('Kirim pesan uji WhatsApp', 'WhatsApp')
  async testSend(@Body() dto: SendWhatsappTestDto) {
    return {
      data: await this.whatsappService.sendText({
        phone: dto.phone,
        message: dto.message,
      }),
    };
  }
}
