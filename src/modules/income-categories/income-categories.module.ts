import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  IncomeCategory,
  IncomeCategorySchema,
} from './entities/income-category.entity';
import { IncomeCategoriesController } from './income-categories.controller';
import { IncomeCategoriesService } from './income-categories.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: IncomeCategory.name, schema: IncomeCategorySchema },
    ]),
  ],
  controllers: [IncomeCategoriesController],
  providers: [IncomeCategoriesService],
  exports: [IncomeCategoriesService, MongooseModule],
})
export class IncomeCategoriesModule {}
