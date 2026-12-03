import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { Model, QueryFilter, Types } from 'mongoose';
import { phoneVariants } from '../../common/utils/phone.util';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { Role, RoleDocument } from '../roles/entities/role.entity';
import { avatarUrl, removeAvatarFile } from '../../common/utils/avatar.util';

import { User, UserDocument } from './entities/user.entity';

import { CreateUserDto } from './dtos/create-user.dto';
import { QueryUserDto } from './dtos/query-user.dto';
import { ResetPasswordDto, UpdateUserDto } from './dtos/update-user.dto';
import { UpdateProfileDto } from '../auth/dtos/update-profile.dto';

const BCRYPT_ROUNDS = 12;
/** Role yang tidak boleh disentuh juragan (admin) dari menu User. */
const PRIVILEGED_ROLES = ['super_admin'];
/** Role yang boleh diberikan juragan saat mengelola akun penghuninya. */
const ASSIGNABLE_ROLE_KEYS = ['admin', 'user'];

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>,
    private readonly configService: ConfigService,
  ) {}

  /** Pilihan role untuk form user; juragan dibatasi ke admin & user. */
  async assignableRoles(actor: AuthUser) {
    const keys =
      actor.roleKey === 'super_admin' ? null : ASSIGNABLE_ROLE_KEYS.slice();
    const filter = keys ? { key: { $in: keys } } : {};
    return this.roleModel
      .find(filter)
      .select('key name')
      .sort({ name: 1 })
      .lean();
  }

  async list(query: QueryUserDto = { page: 1, limit: 10 }, actor?: AuthUser) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));

    const filter: QueryFilter<UserDocument> = {};
    if (query.roleKey) filter.roleKey = query.roleKey;
    if (query.isActive !== undefined) filter.isActive = query.isActive;
    if (query.q?.trim()) {
      const regex = new RegExp(
        query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i',
      );
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }

    const [rows, total] = await Promise.all([
      this.userModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.userModel.countDocuments(filter),
    ]);

    const lastAdminId = await this.getLastAdminId();

    return {
      items: rows
        .filter((row) => !this.isPrivileged(row.roleKey, actor))
        .map((row) => ({
          ...this.sanitize(row),
          isPrimaryAdmin: row._id.toString() === lastAdminId,
        })),
      meta: { total, page, limit, pageCount: Math.ceil(total / limit) || 1 },
    };
  }

  async findById(id: string, actor?: AuthUser) {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Pengguna tidak ditemukan.');
    const user = await this.userModel.findById(id).lean();
    if (!user || this.isPrivileged(user.roleKey, actor))
      throw new NotFoundException('Pengguna tidak ditemukan.');
    return this.sanitize(user);
  }

  /** Super admin hanya terlihat/dikelola oleh super admin. */
  private isPrivileged(roleKey: string, actor?: AuthUser) {
    return (
      PRIVILEGED_ROLES.includes(roleKey) && actor?.roleKey !== 'super_admin'
    );
  }

  async findForAuth(identifier: string) {
    const clean = identifier.trim();
    if (!clean) return null;

    if (clean.includes('@')) {
      return this.userModel
        .findOne({ email: clean.toLowerCase() })
        .select('+passwordHash +refreshTokens')
        .exec();
    }

    const variants = phoneVariants(clean);
    return this.userModel
      .findOne({
        $or: [
          ...variants.map((phone) => ({ phone })),
          { email: clean.toLowerCase() },
        ],
      })
      .select('+passwordHash +refreshTokens')
      .exec();
  }

  async findByEmailWithPassword(email: string) {
    return this.findForAuth(email);
  }

  async findByIdWithRefreshTokens(id: string) {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.userModel.findById(id).select('+refreshTokens').exec();
  }

  async findByIdWithPassword(id: string) {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.userModel
      .findById(id)
      .select('+passwordHash +refreshTokens')
      .exec();
  }

  async getAuthUser(id: string): Promise<AuthUser> {
    if (!Types.ObjectId.isValid(id))
      throw new UnauthorizedException('Sesi tidak valid.');
    const user = await this.userModel.findById(id).lean();
    if (!user || !user.isActive)
      throw new UnauthorizedException('Akun tidak aktif.');

    const role = await this.roleModel.findOne({ key: user.roleKey }).lean();
    if (!role)
      throw new UnauthorizedException('Role pengguna tidak ditemukan.');

    const rawPermissions = role.permissions || [];
    const expandedPermissions = new Set<string>(rawPermissions);

    // Jika memiliki [menuKey].read -> tambahkan juga [menuKey] agar menu aktif di navigasi
    rawPermissions.forEach((p) => {
      expandedPermissions.add(p);
      if (p.endsWith('.read')) {
        expandedPermissions.add(p.replace(/\.read$/, ''));
      }
    });

    const permissions = Array.from(expandedPermissions);

    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      roleKey: user.roleKey,
      roleName: role.name,
      phone: user.phone ?? '',
      businessName: user.businessName ?? '',
      bankName: user.bankName ?? '',
      bankAccountNumber: user.bankAccountNumber ?? '',
      bankAccountHolder: user.bankAccountHolder ?? '',
      avatarFileId: user.avatarFileId ?? null,
      avatarUrl: avatarUrl(user.avatarFileId),
      mustChangePassword: user.mustChangePassword,
      permissions,
    };
  }

  async create(dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.userModel.findOne({ email });
    if (existing) throw new ConflictException('Email sudah digunakan.');

    if (dto.phone) {
      const phoneTaken = await this.userModel.findOne({
        phone: { $in: phoneVariants(dto.phone) },
      });
      if (phoneTaken)
        throw new ConflictException('Nomor telepon sudah digunakan.');
    }

    const role = await this.roleModel.findOne({ key: dto.roleKey });
    if (!role)
      throw new BadRequestException(`Role '${dto.roleKey}' tidak valid.`);

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const created = await this.userModel.create({
      name: dto.name.trim(),
      email,
      passwordHash,
      roleKey: dto.roleKey,
      phone: dto.phone ?? '',
      avatarFileId: dto.avatarFileId ?? null,
      isActive: dto.isActive ?? true,
      mustChangePassword: false,
    });

    return this.sanitize(created.toObject());
  }

  async update(id: string, dto: UpdateUserDto, actor?: AuthUser) {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Pengguna tidak ditemukan.');
    const user = await this.userModel.findById(id);
    if (!user || this.isPrivileged(user.roleKey, actor))
      throw new NotFoundException('Pengguna tidak ditemukan.');

    // Juragan hanya boleh memberi role admin / user.
    if (
      dto.roleKey &&
      actor?.roleKey !== 'super_admin' &&
      !ASSIGNABLE_ROLE_KEYS.includes(dto.roleKey)
    ) {
      throw new ForbiddenException(
        'Role tersebut hanya dapat diberikan super admin.',
      );
    }

    if (dto.email && dto.email !== user.email) {
      const emailTaken = await this.userModel.findOne({
        email: dto.email,
        _id: { $ne: user._id },
      });
      if (emailTaken) throw new ConflictException('Email sudah digunakan.');
      user.email = dto.email;
    }

    if (dto.phone && dto.phone !== user.phone) {
      const phoneTaken = await this.userModel.findOne({
        phone: { $in: phoneVariants(dto.phone) },
        _id: { $ne: user._id },
      });
      if (phoneTaken)
        throw new ConflictException('Nomor telepon sudah digunakan.');
      user.phone = dto.phone;
    }

    if (dto.roleKey && dto.roleKey !== user.roleKey) {
      const role = await this.roleModel.findOne({ key: dto.roleKey });
      if (!role)
        throw new BadRequestException(`Role '${dto.roleKey}' tidak valid.`);
      user.roleKey = dto.roleKey;
    }

    if (dto.name !== undefined) user.name = dto.name;
    if (dto.avatarFileId !== undefined) user.avatarFileId = dto.avatarFileId;
    if (dto.isActive !== undefined) user.isActive = dto.isActive;

    await user.save();
    return this.sanitize(user.toObject());
  }

  /** Perbarui profil milik sendiri; email & role hanya bisa diubah administrator. */
  async updateProfile(id: string, dto: UpdateProfileDto) {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Pengguna tidak ditemukan.');
    const user = await this.userModel.findById(id);
    if (!user) throw new NotFoundException('Pengguna tidak ditemukan.');

    if (dto.phone !== undefined) {
      const phone = dto.phone.replace(/[\s-]/g, '').trim();
      if (phone !== user.phone) {
        if (phone) {
          const phoneTaken = await this.userModel.findOne({
            phone: { $in: phoneVariants(phone) },
            _id: { $ne: user._id },
          });
          if (phoneTaken)
            throw new ConflictException('Nomor telepon sudah digunakan.');
        }
        user.phone = phone;
      }
    }

    user.name = dto.name.trim();
    if (dto.businessName !== undefined)
      user.businessName = dto.businessName.trim();
    if (dto.bankName !== undefined) user.bankName = dto.bankName.trim();
    if (dto.bankAccountNumber !== undefined)
      user.bankAccountNumber = dto.bankAccountNumber.trim();
    if (dto.bankAccountHolder !== undefined)
      user.bankAccountHolder = dto.bankAccountHolder.trim();

    await user.save();
    return this.getAuthUser(id);
  }

  /** Simpan nama file foto profil baru, hapus file lama bila ada. */
  async updateAvatar(id: string, filename: string) {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Pengguna tidak ditemukan.');
    const user = await this.userModel.findById(id);
    if (!user) throw new NotFoundException('Pengguna tidak ditemukan.');

    const previous = user.avatarFileId;
    user.avatarFileId = filename;
    await user.save();

    if (previous && previous !== filename) removeAvatarFile(previous);
    return this.getAuthUser(id);
  }

  /**
   * Cari akun berdasarkan email atau nomor HP (format `08…` maupun `+62…`).
   * Dipakai peserta untuk menentukan tautan / deteksi bentrok.
   */
  async findByEmailOrPhone(email?: string, phone?: string) {
    const or: QueryFilter<UserDocument>[] = [];
    if (email) or.push({ email: email.trim().toLowerCase() });
    const variants = phoneVariants(phone);
    if (variants.length) or.push({ phone: { $in: variants } });
    if (!or.length) return null;

    return this.userModel
      .findOne({ $or: or })
      .select('name email phone roleKey isActive')
      .lean();
  }

  /** Buat akun login untuk data master (peserta/), wajib ganti sandi saat login pertama. */
  async createAccount(dto: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    roleKey: string;
  }) {
    await this.assertContactAvailable(dto.email, dto.phone);

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const created = await this.userModel.create({
      name: dto.name.trim(),
      email: dto.email.trim().toLowerCase(),
      phone: dto.phone ?? '',
      passwordHash,
      roleKey: dto.roleKey,
      isActive: true,
      mustChangePassword: true,
    });

    return { id: created._id.toString() };
  }

  /**
   * Samakan identifier login dengan data master (email & nomor HP).
   * Melempar 409 bila sudah dipakai akun lain; tidak ada perubahan saat bentrok.
   */
  async syncContact(
    userId: string,
    contact: { email?: string; phone?: string },
  ) {
    if (!Types.ObjectId.isValid(userId)) return;
    const user = await this.userModel.findById(userId);
    if (!user) return;

    const nextEmail = contact.email?.trim().toLowerCase();
    const nextPhone = contact.phone?.trim();

    const emailChanged = Boolean(nextEmail) && nextEmail !== user.email;
    const phoneChanged =
      nextPhone !== undefined && nextPhone !== (user.phone ?? '');

    if (!emailChanged && !phoneChanged) return;

    await this.assertContactAvailable(
      emailChanged ? nextEmail : undefined,
      phoneChanged ? nextPhone : undefined,
      user.id,
    );

    if (emailChanged && nextEmail) user.email = nextEmail;
    if (phoneChanged) user.phone = nextPhone ?? '';
    await user.save();
  }

  /**
   * Akun login penghuni — dibuat otomatis saat juragan menambah penghuni.
   * Identitas login = email penghuni; sandi awal 8 digit terakhir nomor HP.
   */
  async createResidentAccount(dto: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) {
    return this.createAccount({
      name: dto.name,
      email: dto.email.trim().toLowerCase(),
      phone: dto.phone.trim(),
      password: dto.password,
      roleKey: 'user',
    });
  }

  /** Validasi awal: tolak email/HP yang sudah dipakai akun lain (dipakai sebelum menyimpan penghuni). */
  async assertContactFree(email: string, phone?: string) {
    await this.assertContactAvailable(email, phone);
  }

  /** Nonaktifkan akun (dipakai saat peserta dihapus agar tidak ada akun yatim aktif). */
  async deactivateAccount(userId: string) {
    if (!Types.ObjectId.isValid(userId)) return;
    await this.userModel.updateOne(
      { _id: userId },
      { isActive: false, refreshTokens: [] },
    );
  }

  /** Kompensasi: hapus akun yang baru dibuat bila penyimpanan peserta gagal. */
  async deleteAccount(userId: string) {
    if (!Types.ObjectId.isValid(userId)) return;
    await this.userModel.deleteOne({ _id: userId });
  }

  private async assertContactAvailable(
    email?: string,
    phone?: string,
    excludeId?: string,
  ) {
    const notSelf = excludeId ? { _id: { $ne: excludeId } } : {};

    if (email) {
      const taken = await this.userModel.exists({
        email: email.trim().toLowerCase(),
        ...notSelf,
      });
      if (taken)
        throw new ConflictException('Email sudah digunakan akun lain.');
    }

    const variants = phoneVariants(phone);
    if (variants.length) {
      const taken = await this.userModel.exists({
        phone: { $in: variants },
        ...notSelf,
      });
      if (taken)
        throw new ConflictException('Nomor HP sudah digunakan akun lain.');
    }
  }

  async resetPassword(id: string, dto: ResetPasswordDto, actor?: AuthUser) {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Pengguna tidak ditemukan.');
    const user = await this.userModel.findById(id);
    if (!user || this.isPrivileged(user.roleKey, actor))
      throw new NotFoundException('Pengguna tidak ditemukan.');

    user.passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    user.mustChangePassword = true;
    user.refreshTokens = [];
    user.failedLoginCount = 0;
    user.lockedUntil = null;
    await user.save();

    return { message: 'Kata sandi berhasil direset.' };
  }

  async remove(id: string, currentUserId: string, actor?: AuthUser) {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Pengguna tidak ditemukan.');
    if (id === currentUserId) {
      throw new BadRequestException('Tidak dapat menghapus akun Anda sendiri.');
    }
    const user = await this.userModel.findById(id);
    if (!user || this.isPrivileged(user.roleKey, actor))
      throw new NotFoundException('Pengguna tidak ditemukan.');

    if (user.roleKey === 'user') {
      user.isActive = false;
      user.refreshTokens = [];
      user.failedLoginCount = 0;
      user.lockedUntil = null;
      await user.save();
      return {
        message:
          'Akun peserta berhasil dinonaktifkan (data & riwayat tetap tersimpan).',
      };
    }

    const adminRoleCount = await this.userModel.countDocuments({
      roleKey: 'super_admin',
    });
    if (user.roleKey === 'super_admin' && adminRoleCount <= 1) {
      throw new BadRequestException(
        'Akun administrator terakhir tidak dapat dihapus.',
      );
    }

    if (user._id.toString() === (await this.getLastAdminId())) {
      throw new BadRequestException(
        'Akun administrator utama tidak dapat dihapus.',
      );
    }

    await this.userModel.findByIdAndDelete(id);
    return { message: 'Pengguna berhasil dihapus.' };
  }

  private async getLastAdminId() {
    const adminEmail = (
      this.configService.get<string>('ADMIN_DEFAULT_EMAIL') ??
      'admin.kos@kosjuragan.co.id'
    )
      .trim()
      .toLowerCase();
    const admin = await this.userModel.findOne({ email: adminEmail }).lean();
    return admin?._id.toString();
  }

  private sanitize(
    user: User & { _id: Types.ObjectId; createdAt?: Date; updatedAt?: Date },
  ) {
    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      roleKey: user.roleKey,
      phone: user.phone ?? '',
      businessName: user.businessName ?? '',
      bankName: user.bankName ?? '',
      bankAccountNumber: user.bankAccountNumber ?? '',
      bankAccountHolder: user.bankAccountHolder ?? '',
      avatarFileId: user.avatarFileId ?? null,
      isActive: user.isActive,
      lastLoginAt: user.lastLoginAt,
      mustChangePassword: user.mustChangePassword,
      prefs: user.prefs,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
