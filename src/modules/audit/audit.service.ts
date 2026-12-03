import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter, Types } from 'mongoose';
import { AuditLog, AuditLogDocument } from './entities/audit-log.entity';

export interface RecordAuditInput {
  userId?: string | null;
  userName?: string;
  action: string;
  module: string;
  detail?: string;
  ip?: string;
  userAgent?: string;
}

@Injectable()
export class AuditService {
  constructor(
    @InjectModel(AuditLog.name)
    private readonly auditLogModel: Model<AuditLogDocument>,
  ) {}

  async record(input: RecordAuditInput): Promise<void> {
    try {
      await this.auditLogModel.create({
        userId:
          input.userId && Types.ObjectId.isValid(input.userId)
            ? new Types.ObjectId(input.userId)
            : null,
        userName: input.userName || 'Anonim',
        action: input.action,
        module: input.module,
        detail: input.detail || '',
        ip: input.ip || '',
        userAgent: input.userAgent || '',
      });
    } catch {
      // Audit log tidak boleh menggagalkan request utama
    }
  }

  async list(
    query: { page?: number; limit?: number; module?: string; q?: string } = {},
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

    const filter: QueryFilter<AuditLogDocument> = {};
    if (query.module) filter.module = query.module;
    if (query.q?.trim()) {
      const regex = new RegExp(
        query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i',
      );
      filter.$or = [{ action: regex }, { userName: regex }, { detail: regex }];
    }

    const [items, total, modules] = await Promise.all([
      this.auditLogModel
        .find(filter)
        .sort({ at: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.auditLogModel.countDocuments(filter),
      this.auditLogModel.distinct('module'),
    ]);

    return {
      items: items.map((i) => ({
        id: String(i._id),
        at: i.at ? new Date(i.at).toISOString() : new Date().toISOString(),
        userName: i.userName,
        action: i.action,
        module: i.module,
        detail: i.detail,
        ip: i.ip,
      })),
      meta: {
        total,
        page,
        limit,
        pageCount: Math.ceil(total / limit) || 1,
        modules,
      },
    };
  }
}
