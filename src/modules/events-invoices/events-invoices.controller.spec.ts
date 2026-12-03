import { BadRequestException } from '@nestjs/common';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { EventsInvoicesController } from './events-invoices.controller';

const mockUser: AuthUser = {
  id: 'user-1',
  name: 'Admin MC',
  email: 'admin@mc.co.id',
  phone: '0812000000',
  businessName: 'MC Management',
  avatarUrl: null,
  bankName: 'BCA',
  bankAccountNumber: '123456',
  bankAccountHolder: 'MC Management',
  roleKey: 'super_admin',
  roleName: 'Super Admin',
  mustChangePassword: false,
  permissions: ['events_invoices.read'],
};

describe('EventsInvoicesController.sendWhatsapp', () => {
  const setup = () => {
    const eventsInvoicesService = {
      findOne: jest.fn(() =>
        Promise.resolve({
          id: 'inv-1',
          invoiceNumber: 'INV/2026/001',
          clientPhone: '628123456789',
        }),
      ),
    };
    const whatsappService = {
      sendDocument: jest.fn(() =>
        Promise.resolve({
          success: true,
          messageId: 'WA-123',
          jid: '628123456789@s.whatsapp.net',
          filename: 'Invoice-INV-2026-001.pdf',
        }),
      ),
    };

    const controller = new EventsInvoicesController(
      eventsInvoicesService as never,
      whatsappService as never,
    );

    return { controller, eventsInvoicesService, whatsappService };
  };

  it('rejects requests without PDF file attachment', async () => {
    const { controller } = setup();

    await expect(
      controller.sendWhatsapp('inv-1', {}, mockUser, undefined),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects non-PDF attachments', async () => {
    const { controller } = setup();
    const txtFile = {
      originalname: 'notes.txt',
      mimetype: 'text/plain',
      buffer: Buffer.from('hello'),
    } as Express.Multer.File;

    await expect(
      controller.sendWhatsapp('inv-1', {}, mockUser, txtFile),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('forwards uploaded PDF buffer and caption to WhatsappService', async () => {
    const { controller, eventsInvoicesService, whatsappService } = setup();
    const pdfFile = {
      originalname: 'Invoice-Budi.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4'),
    } as Express.Multer.File;

    const result = await controller.sendWhatsapp(
      'inv-1',
      {
        phone: '08198765432',
        message: 'Halo Kak Budi, berikut invoice acara.',
        filename: 'Invoice-INV-2026-001.pdf',
      },
      mockUser,
      pdfFile,
    );

    expect(eventsInvoicesService.findOne).toHaveBeenCalledWith(
      'inv-1',
      mockUser,
    );
    expect(whatsappService.sendDocument).toHaveBeenCalledWith({
      phone: '08198765432',
      buffer: pdfFile.buffer,
      filename: 'Invoice-INV-2026-001.pdf',
      mimetype: 'application/pdf',
      caption: 'Halo Kak Budi, berikut invoice acara.',
    });
    expect(result.data).toMatchObject({
      success: true,
      messageId: 'WA-123',
    });
  });
});
