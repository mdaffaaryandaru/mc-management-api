import { PATH_METADATA } from '@nestjs/common/constants';
import { MessageTemplatesController } from './message-templates.controller';

describe('MessageTemplatesController', () => {
  it('menggunakan path langsung /message-templates', () => {
    const controllerPath: unknown = Reflect.getMetadata(
      PATH_METADATA,
      MessageTemplatesController,
    );
    expect(controllerPath).toBe('message-templates');
  });
});
