import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  EventInvoice,
  EventInvoiceDocument,
  EventInvoiceStatus,
} from '../events-invoices/entities/event-invoice.entity';
import {
  ExpenseCategory,
  ExpenseCategoryDocument,
} from '../expense-categories/entities/expense-category.entity';
import {
  IncomeCategory,
  IncomeCategoryDocument,
} from '../income-categories/entities/income-category.entity';
import {
  CreateTransactionDto,
  QueryTransactionDto,
  UpdateTransactionDto,
} from './dtos/transaction.dto';
import {
  Transaction,
  TransactionDocument,
  TransactionType,
} from './entities/transaction.entity';

export interface TransactionCategorySummary {
  id: string;
  name: string;
  colorCode: string;
  icon?: string;
  isMandatoryEventCost?: boolean;
  isActive: boolean;
}

export interface TransactionEventSummary {
  id: string;
  invoiceNumber: string;
  eventName: string;
  clientName: string;
  eventDate: string;
  status: EventInvoiceStatus;
}

export interface TransactionResponse {
  id: string;
  type: TransactionType;
  date: string;
  amount: number;
  categoryId: string;
  category: TransactionCategorySummary | null;
  eventInvoiceId: string | null;
  eventInvoice: TransactionEventSummary | null;
  description: string;
  createdAt?: string;
  updatedAt?: string;
}

const escapeRegex = (raw: string) => raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function jakartaNowMonthYear(): { month: number; year: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
  const [year, month] = parts.split('-').map(Number);
  return { month, year };
}

type StoredTransactionDoc = Transaction & {
  _id: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
};

@Injectable()
export class TransactionsService {
  constructor(
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    @InjectModel(ExpenseCategory.name)
    private readonly expenseCategoryModel: Model<ExpenseCategoryDocument>,
    @InjectModel(IncomeCategory.name)
    private readonly incomeCategoryModel: Model<IncomeCategoryDocument>,
    @InjectModel(EventInvoice.name)
    private readonly eventInvoiceModel: Model<EventInvoiceDocument>,
  ) {}

  async list(query?: QueryTransactionDto): Promise<TransactionResponse[]> {
    const filter: Record<string, unknown> = {};

    if (query?.type) {
      filter.type = query.type;
    }

    if (query?.categoryId) {
      if (!Types.ObjectId.isValid(query.categoryId)) {
        throw new BadRequestException('Filter kategori tidak valid.');
      }
      filter.categoryId = new Types.ObjectId(query.categoryId);
    }

    if (query?.eventInvoiceId) {
      if (!Types.ObjectId.isValid(query.eventInvoiceId)) {
        throw new BadRequestException('Filter Event/Invoice tidak valid.');
      }
      filter.eventInvoiceId = new Types.ObjectId(query.eventInvoiceId);
    }

    this.applyDateFilter(filter, query);

    const docs = await this.transactionModel
      .find(filter)
      .sort({ date: -1, createdAt: -1, _id: -1 })
      .lean();

    const mapped = await this.mapManyWithRefs(docs);

    const search = query?.search?.trim().toLowerCase();
    if (!search) {
      return mapped;
    }

    return mapped.filter((item) => {
      const hay = [
        item.description,
        item.category?.name ?? '',
        item.eventInvoice?.invoiceNumber ?? '',
        item.eventInvoice?.eventName ?? '',
        item.eventInvoice?.clientName ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(search);
    });
  }

  async findOne(id: string): Promise<TransactionResponse> {
    const doc = await this.findByIdOrFail(id);
    const [mapped] = await this.mapManyWithRefs([doc.toObject()]);
    return mapped;
  }

  async create(dto: CreateTransactionDto): Promise<TransactionResponse> {
    const amount = Math.round(Number(dto.amount));
    if (!Number.isFinite(amount) || amount < 1) {
      throw new BadRequestException('Nominal transaksi minimal Rp 1.');
    }

    const categoryObjectId = await this.assertValidCategory(
      dto.type,
      dto.categoryId,
    );
    const eventInvoiceObjectId = await this.resolveEventInvoiceId(
      dto.type,
      dto.eventInvoiceId,
    );

    const created = await this.transactionModel.create({
      type: dto.type,
      date: dto.date.trim(),
      amount,
      categoryId: categoryObjectId,
      eventInvoiceId: eventInvoiceObjectId,
      description: dto.description?.trim() ?? '',
    });

    const [mapped] = await this.mapManyWithRefs([created.toObject()]);
    return mapped;
  }

  async update(
    id: string,
    dto: UpdateTransactionDto,
  ): Promise<TransactionResponse> {
    const doc = await this.findByIdOrFail(id);
    const nextType = dto.type ?? doc.type;
    const nextCategoryId = dto.categoryId ?? doc.categoryId.toString();

    const categoryObjectId = await this.assertValidCategory(
      nextType,
      nextCategoryId,
    );

    const rawEventId =
      dto.eventInvoiceId !== undefined
        ? dto.eventInvoiceId
        : nextType === 'INCOME'
          ? null
          : (doc.eventInvoiceId?.toString() ?? null);

    const eventInvoiceObjectId = await this.resolveEventInvoiceId(
      nextType,
      rawEventId,
    );

    if (dto.amount !== undefined) {
      const amount = Math.round(Number(dto.amount));
      if (!Number.isFinite(amount) || amount < 1) {
        throw new BadRequestException('Nominal transaksi minimal Rp 1.');
      }
      doc.amount = amount;
    }

    if (dto.date !== undefined) {
      doc.date = dto.date.trim();
    }
    if (dto.description !== undefined) {
      doc.description = dto.description.trim();
    }

    doc.type = nextType;
    doc.categoryId = categoryObjectId;
    doc.eventInvoiceId = eventInvoiceObjectId;

    await doc.save();

    const [mapped] = await this.mapManyWithRefs([doc.toObject()]);
    return mapped;
  }

  async remove(id: string) {
    const doc = await this.findByIdOrFail(id);
    await this.transactionModel.deleteOne({ _id: doc._id });
    return { success: true };
  }

  private applyDateFilter(
    filter: Record<string, unknown>,
    query?: QueryTransactionDto,
  ) {
    if (!query) return;

    if (query.startDate || query.endDate) {
      const range: Record<string, string> = {};
      if (query.startDate) range.$gte = query.startDate;
      if (query.endDate) range.$lte = query.endDate;
      filter.date = range;
      return;
    }

    if (query.mode === 'all') {
      return;
    }

    const now = jakartaNowMonthYear();
    if (query.mode === 'yearly') {
      const targetYear = query.year ?? now.year;
      filter.date = { $regex: `^${targetYear}-` };
      return;
    }

    if (query.mode === 'monthly') {
      const targetYear = query.year ?? now.year;
      const targetMonth = query.month ?? now.month;
      const prefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}-`;
      filter.date = { $regex: `^${escapeRegex(prefix)}` };
      return;
    }

    if (query.year && query.month) {
      const prefix = `${query.year}-${String(query.month).padStart(2, '0')}-`;
      filter.date = { $regex: `^${escapeRegex(prefix)}` };
    } else if (query.year) {
      filter.date = { $regex: `^${query.year}-` };
    } else if (query.month) {
      const token = `-${String(query.month).padStart(2, '0')}-`;
      filter.date = { $regex: escapeRegex(token) };
    }
  }

  private async assertValidCategory(
    type: TransactionType,
    categoryId: string,
  ): Promise<Types.ObjectId> {
    if (!Types.ObjectId.isValid(categoryId)) {
      throw new BadRequestException('Kategori transaksi tidak valid.');
    }

    if (type === 'EXPENSE') {
      const cat = await this.expenseCategoryModel
        .findById(categoryId)
        .select({ _id: 1 })
        .lean();
      if (!cat) {
        throw new BadRequestException(
          'Kategori pengeluaran tidak ditemukan di Master Data.',
        );
      }
      return new Types.ObjectId(categoryId);
    }

    const incomeCat = await this.incomeCategoryModel
      .findById(categoryId)
      .select({ _id: 1, isSystemDefault: 1, name: 1 })
      .lean();
    if (!incomeCat) {
      throw new BadRequestException(
        'Kategori pemasukan tidak ditemukan di Master Data.',
      );
    }
    if (incomeCat.isSystemDefault || incomeCat.name.toLowerCase() === 'mc') {
      throw new BadRequestException(
        'Kategori pemasukan MC dihitung otomatis dari pembayaran Event & Invoice.',
      );
    }
    return new Types.ObjectId(categoryId);
  }

  private async resolveEventInvoiceId(
    type: TransactionType,
    rawEventId?: string | null,
  ): Promise<Types.ObjectId | null> {
    const trimmed = rawEventId?.trim();
    if (!trimmed) {
      return null;
    }

    if (type === 'INCOME') {
      throw new BadRequestException(
        'Link ke Event hanya berlaku untuk transaksi pengeluaran.',
      );
    }

    if (!Types.ObjectId.isValid(trimmed)) {
      throw new BadRequestException('Event/Invoice tertaut tidak valid.');
    }

    const exists = await this.eventInvoiceModel.exists({ _id: trimmed });
    if (!exists) {
      throw new BadRequestException(
        'Event/Invoice yang ditautkan tidak ditemukan.',
      );
    }

    return new Types.ObjectId(trimmed);
  }

  private async findByIdOrFail(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Transaksi keuangan tidak ditemukan.');
    }
    const doc = await this.transactionModel.findById(id);
    if (!doc) {
      throw new NotFoundException('Transaksi keuangan tidak ditemukan.');
    }
    return doc;
  }

  private async mapManyWithRefs(
    docs: StoredTransactionDoc[],
  ): Promise<TransactionResponse[]> {
    if (docs.length === 0) return [];

    const expenseCatIds = new Set<string>();
    const incomeCatIds = new Set<string>();
    const eventIds = new Set<string>();

    for (const doc of docs) {
      if (doc.type === 'EXPENSE') {
        expenseCatIds.add(doc.categoryId.toString());
      } else {
        incomeCatIds.add(doc.categoryId.toString());
      }
      if (doc.eventInvoiceId) {
        eventIds.add(doc.eventInvoiceId.toString());
      }
    }

    const [expenseCats, incomeCats, events] = await Promise.all([
      expenseCatIds.size > 0
        ? this.expenseCategoryModel
            .find({ _id: { $in: Array.from(expenseCatIds) } })
            .lean()
        : Promise.resolve([]),
      incomeCatIds.size > 0
        ? this.incomeCategoryModel
            .find({ _id: { $in: Array.from(incomeCatIds) } })
            .lean()
        : Promise.resolve([]),
      eventIds.size > 0
        ? this.eventInvoiceModel
            .find({ _id: { $in: Array.from(eventIds) } })
            .select({
              invoiceNumber: 1,
              eventName: 1,
              clientName: 1,
              eventDate: 1,
              status: 1,
            })
            .lean()
        : Promise.resolve([]),
    ]);

    const expenseCatMap = new Map<string, TransactionCategorySummary>();
    for (const c of expenseCats) {
      expenseCatMap.set(c._id.toString(), {
        id: c._id.toString(),
        name: c.name,
        colorCode: c.colorCode,
        icon: c.icon,
        isMandatoryEventCost: c.isMandatoryEventCost,
        isActive: c.isActive,
      });
    }

    const incomeCatMap = new Map<string, TransactionCategorySummary>();
    for (const c of incomeCats) {
      incomeCatMap.set(c._id.toString(), {
        id: c._id.toString(),
        name: c.name,
        colorCode: c.colorCode,
        isActive: c.isActive,
      });
    }

    const eventMap = new Map<string, TransactionEventSummary>();
    for (const e of events) {
      eventMap.set(e._id.toString(), {
        id: e._id.toString(),
        invoiceNumber: e.invoiceNumber,
        eventName: e.eventName,
        clientName: e.clientName,
        eventDate: e.eventDate,
        status: e.status,
      });
    }

    return docs.map((doc) => {
      const catIdStr = doc.categoryId.toString();
      const eventIdStr = doc.eventInvoiceId
        ? doc.eventInvoiceId.toString()
        : null;
      return {
        id: doc._id.toString(),
        type: doc.type,
        date: doc.date,
        amount: doc.amount,
        categoryId: catIdStr,
        category:
          doc.type === 'EXPENSE'
            ? (expenseCatMap.get(catIdStr) ?? null)
            : (incomeCatMap.get(catIdStr) ?? null),
        eventInvoiceId: eventIdStr,
        eventInvoice: eventIdStr ? (eventMap.get(eventIdStr) ?? null) : null,
        description: doc.description ?? '',
        createdAt: doc.createdAt
          ? new Date(doc.createdAt).toISOString()
          : undefined,
        updatedAt: doc.updatedAt
          ? new Date(doc.updatedAt).toISOString()
          : undefined,
      };
    });
  }
}
