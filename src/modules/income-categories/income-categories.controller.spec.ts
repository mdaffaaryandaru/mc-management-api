import { PATH_METADATA } from '@nestjs/common/constants';
import { IncomeCategoriesController } from './income-categories.controller';

describe('IncomeCategoriesController', () => {
  it('menggunakan path langsung /income-categories', () => {
    const controllerPath: unknown = Reflect.getMetadata(
      PATH_METADATA,
      IncomeCategoriesController,
    );
    expect(controllerPath).toBe('income-categories');
  });
});
