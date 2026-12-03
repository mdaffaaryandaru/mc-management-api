import { IsString, MaxLength, MinLength } from 'class-validator';

export class RequestPairingCodeDto {
  @IsString()
  @MinLength(8, { message: 'Nomor WhatsApp minimal 8 digit.' })
  @MaxLength(25, { message: 'Nomor WhatsApp maksimal 25 karakter.' })
  phoneNumber!: string;
}

export class SendWhatsappTestDto {
  @IsString()
  @MinLength(6, { message: 'Nomor tujuan minimal 6 digit.' })
  @MaxLength(30, { message: 'Nomor tujuan maksimal 30 karakter.' })
  phone!: string;

  @IsString()
  @MinLength(1, { message: 'Pesan uji tidak boleh kosong.' })
  @MaxLength(2000, { message: 'Pesan uji maksimal 2000 karakter.' })
  message!: string;
}
