import { Types } from 'mongoose';
import { MessageTemplatesService } from './message-templates.service';

describe('MessageTemplatesService', () => {
  const setup = (
    options: {
      exists?: boolean;
      findById?: unknown;
    } = {},
  ) => {
    const created = {
      _id: new Types.ObjectId(),
      type: 'REMINDER_H_MINUS_1' as const,
      title: 'Reminder H-1 Wedding',
      content: 'Halo {{clientName}}, semangat untuk acara {{eventName}} besok!',
      isActive: true,
    };
    const chain = {
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([created]),
    };
    const model = {
      find: jest.fn().mockReturnValue(chain),
      exists: jest.fn().mockResolvedValue(options.exists ?? false),
      create: jest.fn().mockResolvedValue(created),
      findById: jest.fn().mockResolvedValue(options.findById ?? null),
      deleteOne: jest.fn().mockResolvedValue({}),
    };
    return {
      service: new MessageTemplatesService(model as never),
      model,
      created,
    };
  };

  it('membuat template pesan WhatsApp dengan default type dan trimming', async () => {
    const { service, model, created } = setup();

    const result = await service.create({
      title: '  Reminder H-1 Wedding  ',
      content:
        '  Halo {{clientName}}, semangat untuk acara {{eventName}} besok!  ',
    });

    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'REMINDER_H_MINUS_1',
        title: 'Reminder H-1 Wedding',
        content:
          'Halo {{clientName}}, semangat untuk acara {{eventName}} besok!',
        isActive: true,
      }),
    );
    expect(result).toMatchObject({
      id: created._id.toString(),
      type: 'REMINDER_H_MINUS_1',
      title: 'Reminder H-1 Wedding',
      isActive: true,
    });
  });

  it('memfilter list berdasarkan type dan activeOnly', async () => {
    const { service, model } = setup();

    await service.list({ type: 'INVOICE_SEND', activeOnly: 'true' });

    expect(model.find).toHaveBeenCalledWith({
      type: 'INVOICE_SEND',
      isActive: true,
    });
  });

  it('menolak judul template yang sudah ada', async () => {
    const { service } = setup({ exists: true });

    await expect(
      service.create({
        title: 'Reminder H-1 Wedding',
        content: 'Halo {{clientName}}',
      }),
    ).rejects.toThrow('sudah ada');
  });

  it('melempar NotFound saat id tidak valid', async () => {
    const { service } = setup();

    await expect(service.update('id-salah', { title: 'Baru' })).rejects.toThrow(
      'tidak ditemukan',
    );
  });
});
