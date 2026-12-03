import { PATH_METADATA } from '@nestjs/common/constants';
import { ServiceCatalogsController } from './service-catalogs.controller';

describe('ServiceCatalogsController', () => {
  it('menggunakan path langsung /service-catalogs', () => {
    const controllerPath: unknown = Reflect.getMetadata(
      PATH_METADATA,
      ServiceCatalogsController,
    );
    expect(controllerPath).toBe('service-catalogs');
  });
});
