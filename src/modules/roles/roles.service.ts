import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Role, RoleDocument } from './entities/role.entity';
import { User } from '../users/entities/user.entity';
import { Menu, MenuDocument } from '../menus/entities/menu.entity';
import {
  CreateRoleDto,
  UpdatePermissionsDto,
  UpdateRoleDto,
} from './dtos/role.dto';

const SYSTEM_ROLE_KEY = 'super_admin';

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

export interface PermissionAction {
  action: 'create' | 'read' | 'update' | 'delete';
  key: string;
  label: string;
}

export interface PermissionCatalogItem {
  key: string;
  name: string;
  category: string;
  description: string;
  path?: string;
  actions: PermissionAction[];
}

@Injectable()
export class RolesService {
  constructor(
    @InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Menu.name) private readonly menuModel: Model<MenuDocument>,
  ) {}

  async catalog(): Promise<PermissionCatalogItem[]> {
    const menus = await this.menuModel
      .find({ isActive: true })
      .sort({ order: 1, _id: 1 })
      .lean();

    return menus.map((m) => ({
      key: m.key,
      name: m.title,
      category:
        m.group === 'administrator'
          ? 'Modul Administrator'
          : !m.group || m.group === 'main'
            ? 'Menu Utama'
            : `Modul ${m.group.charAt(0).toUpperCase() + m.group.slice(1).replace(/[_-]+/g, ' ')}`,
      description: m.subtitle || `Akses menu navigasi ${m.title} (${m.path})`,
      path: m.path,
      actions: [
        { action: 'create', key: `${m.key}.create`, label: 'Tambah' },
        { action: 'read', key: `${m.key}.read`, label: 'Lihat' },
        { action: 'update', key: `${m.key}.update`, label: 'Ubah' },
        { action: 'delete', key: `${m.key}.delete`, label: 'Hapus' },
      ],
    }));
  }

  async list() {
    const [roles, counts, menus] = await Promise.all([
      this.roleModel.find().sort({ isSystem: -1, name: 1 }).lean(),
      this.userModel.aggregate<{ _id: string; count: number }>([
        { $group: { _id: '$roleKey', count: { $sum: 1 } } },
      ]),
      this.menuModel.find({ isActive: true }).lean(),
    ]);

    const countByKey = new Map(counts.map((row) => [row._id, row.count]));
    const totalCount = menus.length * 4;
    const allMenuGranularKeys = menus.flatMap((m) => [
      `${m.key}.create`,
      `${m.key}.read`,
      `${m.key}.update`,
      `${m.key}.delete`,
      m.key,
    ]);

    return roles.map((role) => ({
      id: role._id.toString(),
      key: role.key,
      name: role.name,
      description: role.description,
      permissions:
        role.key === SYSTEM_ROLE_KEY ? allMenuGranularKeys : role.permissions,
      isSystem: role.isSystem,
      userCount: countByKey.get(role.key) ?? 0,
      permissionCount:
        role.key === SYSTEM_ROLE_KEY ? totalCount : role.permissions.length,
      totalPermissions: totalCount,
    }));
  }

  async create(dto: CreateRoleDto) {
    const base = slugify(dto.name);
    if (!base) throw new BadRequestException('Nama role tidak valid.');

    let key = base;
    let suffix = 1;
    while (await this.roleModel.exists({ key })) {
      if (key === SYSTEM_ROLE_KEY) {
        throw new ConflictException('Nama role menyerupai role sistem.');
      }
      key = `${base}_${suffix}`;
      suffix += 1;
    }

    const created = await this.roleModel.create({
      key,
      name: dto.name.trim(),
      description: dto.description?.trim() ?? '',
      permissions: dto.permissions ?? ['dashboard.view'],
      isSystem: false,
    });

    return (await this.list()).find((role) => role.key === created.key);
  }

  async update(id: string, dto: UpdateRoleDto) {
    const role = await this.findByIdOrFail(id);

    if (dto.name !== undefined) role.name = dto.name.trim();
    if (dto.description !== undefined)
      role.description = dto.description.trim();
    await role.save();

    return (await this.list()).find((row) => row.key === role.key);
  }

  async replacePermissions(id: string, dto: UpdatePermissionsDto) {
    const role = await this.findByIdOrFail(id);
    if (role.key === SYSTEM_ROLE_KEY) {
      throw new BadRequestException(
        'Permission role Administrator selalu penuh dan tidak dapat diubah.',
      );
    }

    role.permissions = [...new Set(dto.permissions)];
    await role.save();

    return (await this.list()).find((row) => row.key === role.key);
  }

  async remove(id: string) {
    const role = await this.findByIdOrFail(id);
    if (role.isSystem || role.key === SYSTEM_ROLE_KEY) {
      throw new BadRequestException('Role sistem tidak dapat dihapus.');
    }

    const used = await this.userModel.countDocuments({ roleKey: role.key });
    if (used > 0) {
      throw new BadRequestException(
        `Role masih dipakai oleh ${used} pengguna. Pindahkan pengguna terlebih dahulu.`,
      );
    }

    await this.roleModel.deleteOne({ _id: role._id });
    return { message: 'Role berhasil dihapus.' };
  }

  private async findByIdOrFail(id: string) {
    const filter = Types.ObjectId.isValid(id) ? { _id: id } : null;
    const role = filter
      ? await this.roleModel.findOne(filter)
      : await this.roleModel.findOne({ key: id });
    if (!role) throw new NotFoundException('Role tidak ditemukan.');
    return role;
  }
}
