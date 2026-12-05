import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import {
  BankAccount,
  BankAccountDocument,
} from '../bank-accounts/entities/bank-account.entity';
import {
  EventCategory,
  EventCategoryDocument,
} from '../event-categories/entities/event-category.entity';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
import {
  AddPaymentLogDto,
  CreateEventInvoiceDto,
  QueryEventInvoiceDto,
  UpdateEventInvoiceDto,
} from './dtos/event-invoice.dto';
import {
  AdditionalItem,
  DiscountType,
  EstimatedMandatoryCosts,
  EventInvoice,
  EventInvoiceDocument,
  EventInvoiceStatus,
  EventReminder,
  PaymentLog,
  PaymentTerm,
  PaymentTermType,
  ReminderMethod,
  ReminderUnit,
} from './entities/event-invoice.entity';
import {
  eventsTimesOverlap,
  type ParsedEventTimeSlot,
  parseEventTimeSlot,
} from './event-time.util';

export { eventsTimesOverlap, parseEventTimeSlot, type ParsedEventTimeSlot };

export interface EventCategoryRefSummary {
  id: string;
  name: string;
  colorCode: string;
}

export interface BankAccountRefSummary {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
}

export interface CalculatedFinancials {
  subtotal: number;
  discountAmount: number;
  grandTotal: number;
  totalPaid: number;
  remainingBalance: number;
  status: EventInvoiceStatus;
}

const escapeRegex = (raw: string) => raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function jakartaTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function normalizeWhatsappPhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 6) {
    throw new BadRequestException('Nomor HP / WhatsApp klien tidak valid.');
  }
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('62')) {
    return digits;
  }
  return digits;
}

export function computeFinancials(params: {
  baseFee: number;
  additionalItems: Array<{ price: number }>;
  discountType: DiscountType;
  discountValue: number;
  paymentLogs: Array<{ amount: number }>;
  requestedStatus?: EventInvoiceStatus;
}): CalculatedFinancials {
  const safeBaseFee = Math.max(0, Math.round(params.baseFee || 0));
  const additionalTotal = params.additionalItems.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.price || 0)),
    0,
  );
  const subtotal = safeBaseFee + additionalTotal;

  let discountAmount = 0;
  if (params.discountType === 'PERCENT') {
    const pct = Math.min(100, Math.max(0, Number(params.discountValue || 0)));
    discountAmount = Math.round((subtotal * pct) / 100);
  } else {
    discountAmount = Math.min(
      subtotal,
      Math.max(0, Math.round(params.discountValue || 0)),
    );
  }

  const grandTotal = Math.max(0, subtotal - discountAmount);
  const totalPaid = params.paymentLogs.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.amount || 0)),
    0,
  );
  const remainingBalance = Math.max(0, grandTotal - totalPaid);

  let status: EventInvoiceStatus;
  if (
    params.requestedStatus === 'DRAFT' ||
    params.requestedStatus === 'CANCELLED'
  ) {
    status = params.requestedStatus;
  } else if (totalPaid <= 0) {
    status = 'UNPAID';
  } else if (remainingBalance > 0) {
    status = 'DP';
  } else {
    status = 'PAID';
  }

  return {
    subtotal,
    discountAmount,
    grandTotal,
    totalPaid,
    remainingBalance,
    status,
  };
}

@Injectable()
export class EventsInvoicesService {
  constructor(
    @InjectModel(EventInvoice.name)
    private readonly eventInvoiceModel: Model<EventInvoiceDocument>,
    @InjectModel(EventCategory.name)
    private readonly eventCategoryModel: Model<EventCategoryDocument>,
    @InjectModel(BankAccount.name)
    private readonly bankAccountModel: Model<BankAccountDocument>,
    @Optional()
    private readonly googleCalendarService?: GoogleCalendarService,
  ) {}

  async generateNextInvoiceNumber(referenceDate?: string): Promise<string> {
    const dateStr =
      referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate)
        ? referenceDate
        : jakartaTodayIso();
    const [year] = dateStr.split('-');
    const prefix = `INV/${year}/`;
    const regex = new RegExp(`^${escapeRegex(prefix)}(\\d+)$`);

    const existing = await this.eventInvoiceModel
      .find({ invoiceNumber: { $regex: `^${escapeRegex(prefix)}\\d+$` } })
      .select({ invoiceNumber: 1 })
      .lean();

    let maxSeq = 0;
    for (const row of existing) {
      const match = regex.exec(row.invoiceNumber);
      if (match) {
        const seq = Number(match[1]);
        if (Number.isFinite(seq) && seq > maxSeq) {
          maxSeq = seq;
        }
      }
    }

    return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
  }

  async list(query?: QueryEventInvoiceDto, currentUser?: AuthUser) {
    const filter: Record<string, unknown> = {};

    if (query?.status) {
      filter.status = query.status;
    }

    if (query?.eventCategoryId) {
      filter.eventCategoryId = new Types.ObjectId(query.eventCategoryId);
    }

    if (query?.startDate || query?.endDate) {
      const range: Record<string, string> = {};
      if (query.startDate) range.$gte = query.startDate;
      if (query.endDate) range.$lte = query.endDate;
      filter.eventDate = range;
    } else if (query?.year && query?.month) {
      const monthPrefix = `${query.year}-${String(query.month).padStart(2, '0')}-`;
      filter.eventDate = { $regex: `^${escapeRegex(monthPrefix)}` };
    } else if (query?.year) {
      filter.eventDate = { $regex: `^${query.year}-` };
    } else if (query?.month) {
      const monthToken = `-${String(query.month).padStart(2, '0')}-`;
      filter.eventDate = { $regex: escapeRegex(monthToken) };
    }

    if (query?.search?.trim()) {
      const safe = escapeRegex(query.search.trim());
      filter.$or = [
        { invoiceNumber: { $regex: safe, $options: 'i' } },
        { clientName: { $regex: safe, $options: 'i' } },
        { eventName: { $regex: safe, $options: 'i' } },
        { venue: { $regex: safe, $options: 'i' } },
      ];
    }

    const docs = await this.eventInvoiceModel
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .lean();

    return this.mapManyWithRefs(docs, currentUser);
  }

  async findOne(id: string, currentUser?: AuthUser) {
    const doc = await this.findByIdOrFail(id);
    const [mapped] = await this.mapManyWithRefs([doc.toObject()], currentUser);
    return mapped;
  }

  async create(dto: CreateEventInvoiceDto, currentUser?: AuthUser) {
    const categoryId = await this.assertEventCategoryExists(
      dto.eventCategoryId,
    );
    const invoiceNumber = dto.invoiceNumber?.trim()
      ? dto.invoiceNumber.trim()
      : await this.generateNextInvoiceNumber(dto.invoiceDate);

    await this.assertInvoiceNumberAvailable(invoiceNumber);

    const additionalItems = this.normalizeAdditionalItems(dto.additionalItems);
    const paymentLogs = await this.normalizePaymentLogs(dto.paymentLogs);
    const discountType = dto.discountType ?? 'FIXED';
    const discountValue = this.normalizeDiscountValue(
      discountType,
      dto.discountValue ?? 0,
    );
    const baseFee = Math.max(0, Math.round(dto.baseFee));
    const estimatedMandatoryCosts = this.normalizeMandatoryCosts(
      dto.estimatedMandatoryCosts,
    );

    const financials = computeFinancials({
      baseFee,
      additionalItems,
      discountType,
      discountValue,
      paymentLogs,
      requestedStatus: dto.status,
    });

    const eventTime = dto.eventTime?.trim() ?? '';
    await this.assertNoScheduleConflict({
      eventDate: dto.eventDate,
      eventTime,
      status: financials.status,
    });

    const createdByUserId =
      currentUser?.id && Types.ObjectId.isValid(currentUser.id)
        ? new Types.ObjectId(currentUser.id)
        : null;

    const created = await this.eventInvoiceModel.create({
      invoiceNumber,
      invoiceDate: dto.invoiceDate,
      clientName: dto.clientName.trim(),
      clientPhone: normalizeWhatsappPhone(dto.clientPhone),
      eventCategoryId: categoryId,
      eventName: dto.eventName.trim(),
      eventDate: dto.eventDate,
      eventTime,
      venue: dto.venue.trim(),
      mainPackageName: dto.mainPackageName?.trim() ?? '',
      mainPackageDescription: dto.mainPackageDescription?.trim() ?? '',
      baseFee,
      additionalItems,
      discountType,
      discountValue,
      grandTotal: financials.grandTotal,
      estimatedMandatoryCosts,
      paymentLogs,
      totalPaid: financials.totalPaid,
      remainingBalance: financials.remainingBalance,
      status: financials.status,
      notes: dto.notes?.trim() ?? '',
      createdByUserId,
      internalNotes: dto.internalNotes?.trim() ?? '',
      todos: { hMinus1Done: false, hPlus1Done: false },
      reminders: this.normalizeReminders(dto.reminders),
      paymentTerms: this.normalizePaymentTerms(dto.paymentTerms),
    });

    const [mapped] = await this.mapManyWithRefs(
      [created.toObject()],
      currentUser,
    );
    await this.syncMappedToGoogleCalendar(mapped, currentUser?.id);
    return mapped;
  }

  async update(id: string, dto: UpdateEventInvoiceDto, currentUser?: AuthUser) {
    const doc = await this.findByIdOrFail(id);

    if (
      dto.invoiceNumber !== undefined &&
      dto.invoiceNumber.trim() !== doc.invoiceNumber
    ) {
      const nextNum = dto.invoiceNumber.trim();
      await this.assertInvoiceNumberAvailable(nextNum, id);
      doc.invoiceNumber = nextNum;
    }

    if (dto.invoiceDate !== undefined) doc.invoiceDate = dto.invoiceDate;
    if (dto.clientName !== undefined) doc.clientName = dto.clientName.trim();
    if (dto.clientPhone !== undefined) {
      doc.clientPhone = normalizeWhatsappPhone(dto.clientPhone);
    }
    if (dto.eventCategoryId !== undefined) {
      doc.eventCategoryId = await this.assertEventCategoryExists(
        dto.eventCategoryId,
      );
    }
    if (dto.eventName !== undefined) doc.eventName = dto.eventName.trim();
    if (dto.eventDate !== undefined) doc.eventDate = dto.eventDate;
    if (dto.eventTime !== undefined) doc.eventTime = dto.eventTime.trim();
    if (dto.venue !== undefined) doc.venue = dto.venue.trim();
    if (dto.mainPackageName !== undefined) {
      doc.mainPackageName = dto.mainPackageName.trim();
    }
    if (dto.mainPackageDescription !== undefined) {
      doc.mainPackageDescription = dto.mainPackageDescription.trim();
    }
    if (dto.baseFee !== undefined) {
      doc.baseFee = Math.max(0, Math.round(dto.baseFee));
    }
    if (dto.additionalItems !== undefined) {
      doc.additionalItems = this.normalizeAdditionalItems(dto.additionalItems);
    }
    if (dto.discountType !== undefined) {
      doc.discountType = dto.discountType;
    }
    if (dto.discountValue !== undefined) {
      doc.discountValue = this.normalizeDiscountValue(
        doc.discountType,
        dto.discountValue,
      );
    } else if (dto.discountType !== undefined) {
      doc.discountValue = this.normalizeDiscountValue(
        doc.discountType,
        doc.discountValue,
      );
    }
    if (dto.estimatedMandatoryCosts !== undefined) {
      doc.estimatedMandatoryCosts = this.normalizeMandatoryCosts({
        assistFee:
          dto.estimatedMandatoryCosts.assistFee ??
          doc.estimatedMandatoryCosts?.assistFee,
        operationalCost:
          dto.estimatedMandatoryCosts.operationalCost ??
          doc.estimatedMandatoryCosts?.operationalCost,
      });
    }
    if (dto.paymentLogs !== undefined) {
      doc.paymentLogs = await this.normalizePaymentLogs(dto.paymentLogs);
    }
    if (dto.notes !== undefined) {
      doc.notes = dto.notes.trim();
    }
    if (dto.internalNotes !== undefined) {
      if (!this.canAccessInternalNotes(doc, currentUser)) {
        throw new ForbiddenException(
          'Catatan internal hanya dapat dilihat dan diubah oleh pembuat invoice.',
        );
      }
      const nextInternalNotes = dto.internalNotes.trim();
      doc.internalNotes = nextInternalNotes;
      if (
        !doc.createdByUserId &&
        nextInternalNotes &&
        currentUser?.id &&
        Types.ObjectId.isValid(currentUser.id)
      ) {
        doc.createdByUserId = new Types.ObjectId(currentUser.id);
      }
    }
    if (dto.reminders !== undefined) {
      doc.reminders = this.normalizeReminders(dto.reminders);
    }
    if (dto.paymentTerms !== undefined) {
      doc.paymentTerms = this.normalizePaymentTerms(dto.paymentTerms);
    }

    const financials = computeFinancials({
      baseFee: doc.baseFee,
      additionalItems: doc.additionalItems,
      discountType: doc.discountType,
      discountValue: doc.discountValue,
      paymentLogs: doc.paymentLogs,
      requestedStatus: dto.status ?? doc.status,
    });

    await this.assertNoScheduleConflict({
      eventDate: doc.eventDate,
      eventTime: doc.eventTime ?? '',
      status: financials.status,
      excludeId: id,
    });

    doc.grandTotal = financials.grandTotal;
    doc.totalPaid = financials.totalPaid;
    doc.remainingBalance = financials.remainingBalance;
    doc.status = financials.status;

    await doc.save();
    const [mapped] = await this.mapManyWithRefs([doc.toObject()], currentUser);
    await this.syncMappedToGoogleCalendar(mapped, currentUser?.id);
    return mapped;
  }

  async addPayment(id: string, dto: AddPaymentLogDto, currentUser?: AuthUser) {
    const doc = await this.findByIdOrFail(id);
    if (doc.status === 'CANCELLED') {
      throw new BadRequestException(
        'Invoice berstatus Cancelled tidak dapat menerima pembayaran baru.',
      );
    }

    const [normalizedLog] = await this.normalizePaymentLogs([dto]);
    doc.paymentLogs.push(normalizedLog);

    const requestedStatus: EventInvoiceStatus | undefined =
      doc.status === 'DRAFT' ? undefined : doc.status;

    const financials = computeFinancials({
      baseFee: doc.baseFee,
      additionalItems: doc.additionalItems,
      discountType: doc.discountType,
      discountValue: doc.discountValue,
      paymentLogs: doc.paymentLogs,
      requestedStatus,
    });

    doc.grandTotal = financials.grandTotal;
    doc.totalPaid = financials.totalPaid;
    doc.remainingBalance = financials.remainingBalance;
    doc.status = financials.status;

    await doc.save();
    const [mapped] = await this.mapManyWithRefs([doc.toObject()], currentUser);
    await this.syncMappedToGoogleCalendar(mapped, currentUser?.id);
    return mapped;
  }

  async removePayment(id: string, paymentId: string, currentUser?: AuthUser) {
    const doc = await this.findByIdOrFail(id);
    if (!Types.ObjectId.isValid(paymentId)) {
      throw new NotFoundException('Log pembayaran tidak ditemukan.');
    }

    const initialLength = doc.paymentLogs.length;
    doc.paymentLogs = doc.paymentLogs.filter(
      (log) => log._id.toString() !== paymentId,
    );

    if (doc.paymentLogs.length === initialLength) {
      throw new NotFoundException('Log pembayaran tidak ditemukan.');
    }

    const financials = computeFinancials({
      baseFee: doc.baseFee,
      additionalItems: doc.additionalItems,
      discountType: doc.discountType,
      discountValue: doc.discountValue,
      paymentLogs: doc.paymentLogs,
      requestedStatus: doc.status,
    });

    doc.grandTotal = financials.grandTotal;
    doc.totalPaid = financials.totalPaid;
    doc.remainingBalance = financials.remainingBalance;
    doc.status = financials.status;

    await doc.save();
    const [mapped] = await this.mapManyWithRefs([doc.toObject()], currentUser);
    await this.syncMappedToGoogleCalendar(mapped, currentUser?.id);
    return mapped;
  }

  async remove(id: string) {
    const doc = await this.findByIdOrFail(id);
    await this.eventInvoiceModel.deleteOne({ _id: doc._id });
    if (this.googleCalendarService) {
      try {
        await this.googleCalendarService.syncEventInvoiceRemoved(
          doc._id.toString(),
        );
      } catch {
        // Kegagalan sinkronisasi Google Calendar tidak memblokir penghapusan invoice
      }
    }
    return { success: true };
  }

  private normalizeReminders(
    reminders?: Array<{
      method: ReminderMethod;
      value: number;
      unit: ReminderUnit;
    }>,
  ): EventReminder[] {
    if (!reminders?.length) return [];
    return reminders.slice(0, 5).map((item) => ({
      method: item.method,
      value: Math.max(1, Math.round(Number(item.value) || 1)),
      unit: item.unit,
    }));
  }

  private normalizePaymentTerms(
    terms?: Array<{
      label: string;
      type: PaymentTermType;
      value: number;
    }>,
  ): PaymentTerm[] {
    if (!terms?.length) return [];
    return terms
      .slice(0, 10)
      .filter((item) => item.label?.trim())
      .map((item) => ({
        label: item.label.trim().slice(0, 80),
        type: item.type,
        value:
          item.type === 'PERCENT'
            ? Math.min(100, Math.max(0, Number(item.value) || 0))
            : Math.max(0, Math.round(Number(item.value) || 0)),
      }));
  }

  private async syncMappedToGoogleCalendar(
    mapped: {
      id: string;
      invoiceNumber: string;
      clientName: string;
      clientPhone: string;
      eventName: string;
      eventDate: string;
      eventTime: string;
      venue: string;
      status: EventInvoiceStatus;
      mainPackageName: string;
      eventCategory: EventCategoryRefSummary | null;
      reminders?: EventReminder[];
    },
    actingUserId?: string,
  ): Promise<void> {
    if (!this.googleCalendarService) {
      return;
    }
    try {
      await this.googleCalendarService.syncEventInvoiceMutation(
        {
          id: mapped.id,
          invoiceNumber: mapped.invoiceNumber,
          clientName: mapped.clientName,
          clientPhone: mapped.clientPhone,
          eventName: mapped.eventName,
          eventDate: mapped.eventDate,
          eventTime: mapped.eventTime,
          venue: mapped.venue,
          status: mapped.status,
          mainPackageName: mapped.mainPackageName,
          eventCategoryName: mapped.eventCategory?.name,
          reminders: mapped.reminders,
        },
        actingUserId,
      );
    } catch {
      // Kegagalan sinkronisasi Google Calendar tidak menggagalkan CRUD Event & Invoice
    }
  }

  private async assertNoScheduleConflict(params: {
    eventDate: string;
    eventTime: string;
    status: EventInvoiceStatus;
    excludeId?: string;
  }) {
    if (params.status === 'CANCELLED') {
      return;
    }

    const filter: Record<string, unknown> = {
      eventDate: params.eventDate,
      status: { $ne: 'CANCELLED' },
    };
    if (params.excludeId && Types.ObjectId.isValid(params.excludeId)) {
      filter._id = { $ne: new Types.ObjectId(params.excludeId) };
    }

    const sameDayEvents = await this.eventInvoiceModel
      .find(filter)
      .select({
        invoiceNumber: 1,
        eventName: 1,
        eventDate: 1,
        eventTime: 1,
        venue: 1,
        status: 1,
      })
      .lean();

    const conflict = sameDayEvents.find((item) =>
      eventsTimesOverlap(params.eventTime, item.eventTime),
    );

    if (conflict) {
      const timeLabel = conflict.eventTime?.trim() || 'jam belum ditentukan';
      throw new ConflictException(
        `Jadwal bentrok pada ${params.eventDate}: sudah ada acara "${conflict.eventName}" (${conflict.invoiceNumber}) pada ${timeLabel}.`,
      );
    }
  }

  private canAccessInternalNotes(
    doc: { createdByUserId?: Types.ObjectId | null },
    currentUser?: AuthUser,
  ): boolean {
    if (!currentUser) return true;
    if (!doc.createdByUserId) return true;
    return doc.createdByUserId.toString() === currentUser.id;
  }

  private async findByIdOrFail(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Event & Invoice tidak ditemukan.');
    }
    const doc = await this.eventInvoiceModel.findById(id);
    if (!doc) {
      throw new NotFoundException('Event & Invoice tidak ditemukan.');
    }
    return doc;
  }

  private async assertInvoiceNumberAvailable(
    invoiceNumber: string,
    excludeId?: string,
  ) {
    const filter: Record<string, unknown> = { invoiceNumber };
    if (excludeId) filter._id = { $ne: excludeId };
    if (await this.eventInvoiceModel.exists(filter)) {
      throw new BadRequestException(
        `Nomor invoice "${invoiceNumber}" sudah digunakan.`,
      );
    }
  }

  private async assertEventCategoryExists(
    categoryId: string,
  ): Promise<Types.ObjectId> {
    if (!Types.ObjectId.isValid(categoryId)) {
      throw new BadRequestException('Kategori acara tidak valid.');
    }
    const exists = await this.eventCategoryModel.exists({ _id: categoryId });
    if (!exists) {
      throw new BadRequestException('Kategori acara tidak ditemukan.');
    }
    return new Types.ObjectId(categoryId);
  }

  private normalizeAdditionalItems(
    items?: Array<{ name: string; price: number }>,
  ): AdditionalItem[] {
    if (!items?.length) return [];
    return items.map((item) => ({
      name: item.name.trim(),
      price: Math.max(0, Math.round(item.price || 0)),
    }));
  }

  private normalizeDiscountValue(
    discountType: DiscountType,
    value: number,
  ): number {
    if (discountType === 'PERCENT') {
      return Math.min(100, Math.max(0, Number(value || 0)));
    }
    return Math.max(0, Math.round(value || 0));
  }

  private normalizeMandatoryCosts(costs?: {
    assistFee?: number;
    operationalCost?: number;
  }): EstimatedMandatoryCosts {
    return {
      assistFee: Math.max(0, Math.round(costs?.assistFee ?? 0)),
      operationalCost: Math.max(0, Math.round(costs?.operationalCost ?? 0)),
    };
  }

  private async normalizePaymentLogs(
    logs?: Array<{
      date: string;
      amount: number;
      bankAccountId?: string | null;
      note?: string;
    }>,
  ): Promise<PaymentLog[]> {
    if (!logs?.length) return [];

    const bankIds = Array.from(
      new Set(
        logs
          .map((l) => l.bankAccountId)
          .filter((v): v is string => Boolean(v && v.trim())),
      ),
    );

    if (bankIds.length) {
      for (const bankId of bankIds) {
        if (!Types.ObjectId.isValid(bankId)) {
          throw new BadRequestException('Rekening bank tujuan tidak valid.');
        }
      }
      const foundCount = await this.bankAccountModel.countDocuments({
        _id: { $in: bankIds.map((id) => new Types.ObjectId(id)) },
      });
      if (foundCount !== bankIds.length) {
        throw new BadRequestException('Rekening bank tujuan tidak ditemukan.');
      }
    }

    return logs.map((log) => ({
      _id: new Types.ObjectId(),
      date: log.date,
      amount: Math.max(1, Math.round(log.amount)),
      bankAccountId: log.bankAccountId
        ? new Types.ObjectId(log.bankAccountId)
        : null,
      note: log.note?.trim() ?? '',
    }));
  }

  private async mapManyWithRefs(
    docs: Array<
      EventInvoice & { _id: Types.ObjectId; createdAt?: Date | string }
    >,
    currentUser?: AuthUser,
  ) {
    if (!docs.length) return [];

    const categoryIds = Array.from(
      new Set(
        docs
          .map((d) => d.eventCategoryId?.toString())
          .filter((v): v is string => Boolean(v)),
      ),
    );
    const bankIds = Array.from(
      new Set(
        docs
          .flatMap((d) => d.paymentLogs ?? [])
          .map((p) => p.bankAccountId?.toString())
          .filter((v): v is string => Boolean(v)),
      ),
    );

    type CategoryLean = EventCategory & { _id: Types.ObjectId };
    type BankLean = BankAccount & { _id: Types.ObjectId };

    const [categories, bankAccounts] = await Promise.all([
      categoryIds.length
        ? this.eventCategoryModel
            .find({
              _id: { $in: categoryIds.map((id) => new Types.ObjectId(id)) },
            })
            .lean<CategoryLean[]>()
        : Promise.resolve<CategoryLean[]>([]),
      bankIds.length
        ? this.bankAccountModel
            .find({
              _id: { $in: bankIds.map((id) => new Types.ObjectId(id)) },
            })
            .lean<BankLean[]>()
        : Promise.resolve<BankLean[]>([]),
    ]);

    const categoryMap = new Map<string, EventCategoryRefSummary>(
      categories.map((c) => [
        c._id.toString(),
        { id: c._id.toString(), name: c.name, colorCode: c.colorCode },
      ]),
    );
    const bankMap = new Map<string, BankAccountRefSummary>(
      bankAccounts.map((b) => [
        b._id.toString(),
        {
          id: b._id.toString(),
          bankName: b.bankName,
          accountNumber: b.accountNumber,
          accountHolderName: b.accountHolderName,
        },
      ]),
    );

    return docs.map((doc) => {
      const catId = doc.eventCategoryId?.toString() ?? '';
      const financials = computeFinancials({
        baseFee: doc.baseFee,
        additionalItems: doc.additionalItems ?? [],
        discountType: doc.discountType,
        discountValue: doc.discountValue,
        paymentLogs: doc.paymentLogs ?? [],
        requestedStatus: doc.status,
      });
      const canViewInternalNotes = this.canAccessInternalNotes(
        doc,
        currentUser,
      );

      return {
        id: doc._id.toString(),
        invoiceNumber: doc.invoiceNumber,
        invoiceDate: doc.invoiceDate,
        clientName: doc.clientName,
        clientPhone: doc.clientPhone,
        eventCategoryId: catId,
        eventCategory: categoryMap.get(catId) ?? null,
        eventName: doc.eventName,
        eventDate: doc.eventDate,
        eventTime: doc.eventTime ?? '',
        venue: doc.venue,
        googleEventId: doc.googleEventId ?? null,
        mainPackageName: doc.mainPackageName ?? '',
        mainPackageDescription: doc.mainPackageDescription ?? '',
        baseFee: doc.baseFee,
        additionalItems: (doc.additionalItems ?? []).map((item) => ({
          name: item.name,
          price: item.price,
        })),
        discountType: doc.discountType,
        discountValue: doc.discountValue,
        subtotal: financials.subtotal,
        discountAmount: financials.discountAmount,
        grandTotal: doc.grandTotal,
        estimatedMandatoryCosts: {
          assistFee: doc.estimatedMandatoryCosts?.assistFee ?? 0,
          operationalCost: doc.estimatedMandatoryCosts?.operationalCost ?? 0,
        },
        paymentLogs: (doc.paymentLogs ?? []).map((log) => {
          const bankId = log.bankAccountId?.toString() ?? null;
          return {
            id: log._id.toString(),
            date: log.date,
            amount: log.amount,
            bankAccountId: bankId,
            bankAccount: bankId ? (bankMap.get(bankId) ?? null) : null,
            note: log.note ?? '',
          };
        }),
        totalPaid: doc.totalPaid,
        remainingBalance: doc.remainingBalance,
        status: doc.status,
        notes: doc.notes ?? '',
        createdByUserId: doc.createdByUserId
          ? doc.createdByUserId.toString()
          : null,
        canViewInternalNotes,
        internalNotes: canViewInternalNotes ? (doc.internalNotes ?? '') : '',
        todos: {
          hMinus1Done: doc.todos?.hMinus1Done ?? false,
          hPlus1Done: doc.todos?.hPlus1Done ?? false,
        },
        reminders: (doc.reminders ?? []).map((r) => ({
          method: r.method,
          value: r.value,
          unit: r.unit,
        })),
        paymentTerms: (doc.paymentTerms ?? []).map((t) => ({
          label: t.label,
          type: t.type,
          value: t.value,
        })),
        createdAt:
          doc.createdAt instanceof Date
            ? doc.createdAt.toISOString()
            : typeof doc.createdAt === 'string'
              ? doc.createdAt
              : null,
      };
    });
  }
}
