import { Test } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { Model } from 'mongoose';
import { DatabaseModule } from './database.module';
import { SeedService } from './seed.service';
import { Role } from '../../modules/roles/entities/role.entity';
import { User } from '../../modules/users/entities/user.entity';
import { Menu } from '../../modules/menus/entities/menu.entity';
import { IncomeCategory } from '../../modules/income-categories/entities/income-category.entity';

/** Model mock: cukup punya method yang dipakai seeder. */
const modelMock = () => ({
  findOne: jest.fn().mockReturnValue({ lean: () => Promise.resolve(null) }),
  find: jest.fn().mockReturnValue({
    select: () => ({ lean: () => Promise.resolve([]) }),
  }),
  countDocuments: jest.fn().mockResolvedValue(0),
  updateOne: jest.fn(),
  create: jest.fn(),
  insertMany: jest.fn(),
});

describe('DatabaseModule', () => {
  it('bisa me-resolve SeedService beserta semua model (termasuk IncomeCategory)', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule],
    })
      .overrideProvider(getModelToken(Role.name))
      .useValue(modelMock() as unknown as Model<unknown>)
      .overrideProvider(getModelToken(User.name))
      .useValue(modelMock() as unknown as Model<unknown>)
      .overrideProvider(getModelToken(Menu.name))
      .useValue(modelMock() as unknown as Model<unknown>)
      .overrideProvider(getModelToken(IncomeCategory.name))
      .useValue(modelMock())
      .compile();

    expect(moduleRef.get(SeedService)).toBeInstanceOf(SeedService);
  });
});
