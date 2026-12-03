import { PATH_METADATA } from '@nestjs/common/constants';
import { ExpenseCategoriesController } from './expense-categories.controller';

describe('ExpenseCategoriesController', () => {
  it('menggunakan path langsung /expense-categories', () => {
    const controllerPath: unknown = Reflect.getMetadata(
      PATH_METADATA,
      ExpenseCategoriesController,
    );
    expect(controllerPath).toBe('expense-categories');
  });
});
