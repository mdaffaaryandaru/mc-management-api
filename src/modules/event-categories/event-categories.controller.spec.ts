import { PATH_METADATA } from '@nestjs/common/constants';
import { EventCategoriesController } from './event-categories.controller';

describe('EventCategoriesController', () => {
  it('menggunakan path langsung /event-categories tanpa prefix /master', () => {
    const controllerPath: unknown = Reflect.getMetadata(
      PATH_METADATA,
      EventCategoriesController,
    );
    expect(controllerPath).toBe('event-categories');
  });
});
