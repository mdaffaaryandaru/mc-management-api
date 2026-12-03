import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Role, RoleDocument } from '../../modules/roles/entities/role.entity';
import { User, UserDocument } from '../../modules/users/entities/user.entity';
import { Menu, MenuDocument } from '../../modules/menus/entities/menu.entity';
import {
  IncomeCategory,
  IncomeCategoryDocument,
} from '../../modules/income-categories/entities/income-category.entity';

import { seedAdmin } from './seeds/admin.seed';
import { seedRoles } from './seeds/roles.seed';
import { seedMenus } from './seeds/menus.seed';
import { seedIncomeCategories } from './seeds/income-categories.seed';

/**
 * Bootstrap seeder: dijalankan SEKALI saat backend pertama kali start.
 * Tidak dipanggil oleh endpoint/API manapun.
 */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Menu.name) private readonly menuModel: Model<MenuDocument>,
    @InjectModel(IncomeCategory.name)
    private readonly incomeCategoryModel: Model<IncomeCategoryDocument>,

    private readonly configService: ConfigService,
  ) {}

  async onApplicationBootstrap() {
    await seedRoles(this.roleModel);
    const menusSeeded = await seedMenus(this.menuModel, this.logger);
    const adminCreated = await seedAdmin(this.userModel, this.configService);
    const incomeCategoriesSeeded = await seedIncomeCategories(
      this.incomeCategoryModel,
      this.logger,
    );

    this.logger.log(
      menusSeeded
        ? 'Seed menu awal selesai.'
        : 'Koleksi menu sudah terisi — seed menu dilewati.',
    );

    if (!incomeCategoriesSeeded) {
      this.logger.log(
        'Kategori pemasukan default (MC) sudah tersedia — seed dilewati.',
      );
    }

    if (adminCreated) {
      this.logger.log(
        'Akun administrator awal dibuat. Wajib ganti kata sandi saat login pertama.',
      );
    }
  }
}
