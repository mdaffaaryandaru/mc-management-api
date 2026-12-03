import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  CreateBankAccountDto,
  QueryBankAccountDto,
  UpdateBankAccountDto,
} from './dtos/bank-account.dto';
import {
  BankAccount,
  BankAccountDocument,
} from './entities/bank-account.entity';

@Injectable()
export class BankAccountsService {
  constructor(
    @InjectModel(BankAccount.name)
    private readonly bankModel: Model<BankAccountDocument>,
  ) {}

  async list(query?: QueryBankAccountDto) {
    const filter: Record<string, unknown> = {};
    if (query?.activeOnly === 'true') filter.isActive = true;
    if (query?.primaryOnly === 'true') filter.isPrimary = true;

    const accounts = await this.bankModel
      .find(filter)
      .sort({ isPrimary: -1, isActive: -1, bankName: 1 })
      .lean();
    return accounts.map((acc) => this.toResponse(acc));
  }

  async create(dto: CreateBankAccountDto) {
    const bankName = dto.bankName.trim();
    const accountNumber = dto.accountNumber.trim();
    const accountHolderName = dto.accountHolderName.trim();
    const isPrimary = dto.isPrimary ?? false;
    const isActive = dto.isActive ?? true;

    this.assertValidPrimaryState(isPrimary, isActive);
    await this.assertAccountUnique(bankName, accountNumber);

    const created = await this.bankModel.create({
      bankName,
      accountNumber,
      accountHolderName,
      isPrimary,
      isActive,
    });

    if (created.isPrimary) {
      await this.clearOtherPrimaries(created._id);
    }

    return this.toResponse(created);
  }

  async update(id: string, dto: UpdateBankAccountDto) {
    const account = await this.findByIdOrFail(id);

    const nextBankName =
      dto.bankName !== undefined ? dto.bankName.trim() : account.bankName;
    const nextAccountNumber =
      dto.accountNumber !== undefined
        ? dto.accountNumber.trim()
        : account.accountNumber;
    const nextIsPrimary =
      dto.isPrimary !== undefined ? dto.isPrimary : account.isPrimary;
    const nextIsActive =
      dto.isActive !== undefined ? dto.isActive : account.isActive;

    this.assertValidPrimaryState(nextIsPrimary, nextIsActive);

    if (
      nextBankName !== account.bankName ||
      nextAccountNumber !== account.accountNumber
    ) {
      await this.assertAccountUnique(nextBankName, nextAccountNumber, id);
    }

    account.bankName = nextBankName;
    account.accountNumber = nextAccountNumber;
    if (dto.accountHolderName !== undefined) {
      account.accountHolderName = dto.accountHolderName.trim();
    }
    account.isPrimary = nextIsPrimary;
    account.isActive = nextIsActive;

    await account.save();

    if (account.isPrimary) {
      await this.clearOtherPrimaries(account._id);
    }

    return this.toResponse(account);
  }

  async remove(id: string) {
    const account = await this.findByIdOrFail(id);
    await this.bankModel.deleteOne({ _id: account._id });
    return { success: true };
  }

  private assertValidPrimaryState(isPrimary: boolean, isActive: boolean) {
    if (isPrimary && !isActive) {
      throw new BadRequestException(
        'Rekening utama (Primary) harus berstatus aktif.',
      );
    }
  }

  private async clearOtherPrimaries(keepId: Types.ObjectId) {
    await this.bankModel.updateMany(
      { _id: { $ne: keepId }, isPrimary: true },
      { $set: { isPrimary: false } },
    );
  }

  private async findByIdOrFail(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Rekening bank tidak ditemukan.');
    }
    const account = await this.bankModel.findById(id);
    if (!account) {
      throw new NotFoundException('Rekening bank tidak ditemukan.');
    }
    return account;
  }

  private async assertAccountUnique(
    bankName: string,
    accountNumber: string,
    excludeId?: string,
  ) {
    const filter: Record<string, unknown> = { bankName, accountNumber };
    if (excludeId) filter._id = { $ne: excludeId };
    if (await this.bankModel.exists(filter)) {
      throw new BadRequestException(
        `Rekening ${bankName} (${accountNumber}) sudah terdaftar.`,
      );
    }
  }

  private toResponse(account: BankAccount & { _id: Types.ObjectId }) {
    return {
      id: account._id.toString(),
      bankName: account.bankName,
      accountNumber: account.accountNumber,
      accountHolderName: account.accountHolderName,
      isPrimary: account.isPrimary,
      isActive: account.isActive,
    };
  }
}
