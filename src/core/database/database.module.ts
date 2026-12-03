import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Role, RoleSchema } from '../../modules/roles/entities/role.entity';
import { User, UserSchema } from '../../modules/users/entities/user.entity';
import { Menu, MenuSchema } from '../../modules/menus/entities/menu.entity';
import {
  IncomeCategory,
  IncomeCategorySchema,
} from '../../modules/income-categories/entities/income-category.entity';

import { SeedService } from './seed.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Role.name, schema: RoleSchema },
      { name: User.name, schema: UserSchema },
      { name: Menu.name, schema: MenuSchema },
      { name: IncomeCategory.name, schema: IncomeCategorySchema },
    ]),
  ],
  providers: [SeedService],
})
export class DatabaseModule {}
