import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import {
  CreateMenuDto,
  CreateMenuGroupDto,
  ReorderMenusDto,
  UpdateMenuDto,
  UpdateMenuGroupDto,
} from './dtos/menu.dto';
import { Menu, MenuDocument } from './entities/menu.entity';
import { MenuGroup, MenuGroupDocument } from './entities/menu-group.entity';

function defaultGroupMeta(groupKey: string): { title: string; order: number } {
  if (groupKey === 'main') return { title: 'Menu Utama', order: 0 };
  if (groupKey === 'administrator') {
    return { title: 'Administrator', order: 99 };
  }
  const title = groupKey
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return { title: title || groupKey, order: 50 };
}

@Injectable()
export class MenusService {
  constructor(
    @InjectModel(Menu.name) private readonly menuModel: Model<MenuDocument>,
    @InjectModel(MenuGroup.name)
    private readonly menuGroupModel: Model<MenuGroupDocument>,
  ) {}

  /**
   * Mengambil daftar menu aktif yang berhak diakses oleh pengguna saat ini.
   * Super Admin otomatis mendapatkan seluruh menu aktif.
   * Role lain mendapatkan menu jika memiliki izin `${menu.key}.read` (atau fallback key).
   */
  async listForUser(user: AuthUser) {
    const allMenus = await this.menuModel
      .find({ isActive: true })
      .sort({ order: 1, _id: 1 })
      .lean();

    const allowedMenus =
      user.roleKey === 'super_admin'
        ? allMenus
        : allMenus.filter((m) => {
            const perms = user.permissions || [];
            return perms.includes(`${m.key}.read`) || perms.includes(m.key);
          });

    return allowedMenus.map((m) => ({
      id: m._id.toString(),
      key: m.key,
      title: m.title,
      subtitle: m.subtitle,
      path: m.path,
      icon: m.icon,
      group: m.group,
      order: m.order,
      isActive: m.isActive,
    }));
  }

  /**
   * Mengambil semua menu dalam sistem (untuk Administrator).
   */
  async findAll() {
    const menus = await this.menuModel.find().sort({ order: 1, _id: 1 }).lean();

    return menus.map((m) => ({
      id: m._id.toString(),
      key: m.key,
      title: m.title,
      subtitle: m.subtitle,
      path: m.path,
      icon: m.icon,
      group: m.group,
      order: m.order,
      isActive: m.isActive,
    }));
  }

  /**
   * Mengambil daftar semua grup navigasi yang tersedia, terurut berdasarkan `order`.
   * Selalu menyertakan default 'main' (Menu Utama) dan 'administrator' (Administrator).
   */
  async listGroups() {
    const [storedGroups, distinctGroups] = await Promise.all([
      this.menuGroupModel.find().sort({ order: 1, _id: 1 }).lean(),
      this.menuModel.distinct('group'),
    ]);

    const result = storedGroups.map((g) => ({
      key: g.key,
      title: g.title,
      order: g.order,
    }));

    const existingKeys = new Set(result.map((g) => g.key));

    for (const defaultKey of ['main', 'administrator']) {
      if (!existingKeys.has(defaultKey)) {
        const meta = defaultGroupMeta(defaultKey);
        result.push({ key: defaultKey, title: meta.title, order: meta.order });
        existingKeys.add(defaultKey);
      }
    }

    for (const groupKey of distinctGroups) {
      if (groupKey && !existingKeys.has(groupKey)) {
        const meta = defaultGroupMeta(groupKey);
        result.push({ key: groupKey, title: meta.title, order: meta.order });
        existingKeys.add(groupKey);
      }
    }

    return result.sort(
      (a, b) => a.order - b.order || a.title.localeCompare(b.title),
    );
  }

  /**
   * Membuat grup menu/modul baru.
   */
  async createGroup(dto: CreateMenuGroupDto) {
    const key = dto.key.trim().toLowerCase();
    const existing = await this.menuGroupModel.findOne({ key });
    if (existing) {
      throw new BadRequestException('Key grup navigasi sudah digunakan.');
    }

    const created = await this.menuGroupModel.create({
      key,
      title: dto.title.trim(),
      order: dto.order ?? 50,
    });

    return {
      key: created.key,
      title: created.title,
      order: created.order,
    };
  }

  /**
   * Memperbarui nama atau urutan grup navigasi.
   * Melakukan upsert untuk grup bawaan (main, administrator, master_data, dll).
   */
  async updateGroup(key: string, dto: UpdateMenuGroupDto) {
    const normalizedKey = key.trim().toLowerCase();
    const [existingGroup, distinctGroups] = await Promise.all([
      this.menuGroupModel.findOne({ key: normalizedKey }).lean(),
      this.menuModel.distinct('group'),
    ]);

    const isKnownDefault =
      normalizedKey === 'main' ||
      normalizedKey === 'administrator' ||
      distinctGroups.includes(normalizedKey);

    if (!existingGroup && !isKnownDefault) {
      throw new NotFoundException('Grup menu tidak ditemukan.');
    }

    const fallback = defaultGroupMeta(normalizedKey);
    const nextTitle =
      dto.title?.trim() ?? existingGroup?.title ?? fallback.title;
    const nextOrder =
      dto.order !== undefined
        ? dto.order
        : (existingGroup?.order ?? fallback.order);

    const updated = await this.menuGroupModel.findOneAndUpdate(
      { key: normalizedKey },
      { $set: { key: normalizedKey, title: nextTitle, order: nextOrder } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );

    if (!updated) {
      throw new NotFoundException('Gagal memperbarui grup menu.');
    }

    return {
      key: updated.key,
      title: updated.title,
      order: updated.order,
    };
  }

  /**
   * Memperbarui urutan grup dan/atau urutan serta keanggotaan grup menu secara massal.
   */
  async reorder(dto: ReorderMenusDto) {
    if (dto.groups?.length) {
      const groupOps = dto.groups.map((item) => {
        const normalizedKey = item.key.trim().toLowerCase();
        const fallback = defaultGroupMeta(normalizedKey);
        const setPayload: { order: number; title?: string } = {
          order: item.order,
        };
        if (item.title?.trim()) {
          setPayload.title = item.title.trim();
        }
        return {
          updateOne: {
            filter: { key: normalizedKey },
            update: {
              $set: setPayload,
              $setOnInsert: {
                key: normalizedKey,
                ...(setPayload.title ? {} : { title: fallback.title }),
              },
            },
            upsert: true,
          },
        };
      });
      await this.menuGroupModel.bulkWrite(groupOps);
    }

    if (dto.menus?.length) {
      const menuOps = dto.menus
        .filter((item) => Types.ObjectId.isValid(item.id))
        .map((item) => {
          const setPayload: { order: number; group?: string } = {
            order: item.order,
          };
          if (item.group?.trim()) {
            setPayload.group = item.group.trim().toLowerCase();
          }
          return {
            updateOne: {
              filter: { _id: new Types.ObjectId(item.id) },
              update: { $set: setPayload },
            },
          };
        });
      if (menuOps.length > 0) {
        await this.menuModel.bulkWrite(menuOps);
      }
    }

    const [menus, groups] = await Promise.all([
      this.findAll(),
      this.listGroups(),
    ]);

    return { menus, groups };
  }

  /**
   * Tambah menu baru ke database (oleh Administrator).
   */
  async create(dto: CreateMenuDto) {
    const existing = await this.menuModel.findOne({
      $or: [{ key: dto.key }, { path: dto.path }],
    });
    if (existing) {
      throw new BadRequestException('Key menu atau path URL sudah digunakan.');
    }

    const maxOrderMenu = await this.menuModel.findOne().sort({ order: -1 });
    const nextOrder = (maxOrderMenu?.order ?? 0) + 1;

    const created = await this.menuModel.create({
      key: dto.key,
      title: dto.title,
      subtitle: dto.subtitle || '',
      path: dto.path,
      icon: dto.icon || 'speedometer2',
      group: dto.group || 'main',
      order: dto.order ?? nextOrder,
      isActive: dto.isActive ?? true,
    });

    return {
      id: created._id.toString(),
      key: created.key,
      title: created.title,
      subtitle: created.subtitle,
      path: created.path,
      icon: created.icon,
      group: created.group,
      order: created.order,
      isActive: created.isActive,
    };
  }

  /**
   * Ubah label/judul, grup, urutan, dan tampilan menu. Key dan path tidak diubah.
   */
  async update(id: string, dto: UpdateMenuDto) {
    const menu = await this.menuModel.findByIdAndUpdate(
      id,
      { $set: dto },
      { returnDocument: 'after', runValidators: true },
    );
    if (!menu) throw new NotFoundException('Menu tidak ditemukan.');
    return {
      id: menu._id.toString(),
      key: menu.key,
      title: menu.title,
      subtitle: menu.subtitle,
      path: menu.path,
      icon: menu.icon,
      group: menu.group,
      order: menu.order,
      isActive: menu.isActive,
    };
  }

  /**
   * Hapus menu dari database (hanya untuk menu kustom non-sistem).
   */
  async remove(id: string) {
    const menu = await this.menuModel.findById(id);
    if (!menu) throw new NotFoundException('Menu tidak ditemukan.');
    await this.menuModel.deleteOne({ _id: id });
    return { success: true };
  }
}
