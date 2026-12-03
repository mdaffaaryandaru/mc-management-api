import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  ServiceCatalog,
  ServiceCatalogSchema,
} from './entities/service-catalog.entity';
import { ServiceCatalogsController } from './service-catalogs.controller';
import { ServiceCatalogsService } from './service-catalogs.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ServiceCatalog.name, schema: ServiceCatalogSchema },
    ]),
  ],
  controllers: [ServiceCatalogsController],
  providers: [ServiceCatalogsService],
  exports: [ServiceCatalogsService],
})
export class ServiceCatalogsModule {}
