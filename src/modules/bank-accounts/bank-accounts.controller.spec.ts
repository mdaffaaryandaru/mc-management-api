import { PATH_METADATA } from '@nestjs/common/constants';
import { BankAccountsController } from './bank-accounts.controller';

describe('BankAccountsController', () => {
  it('menggunakan path langsung /bank-accounts', () => {
    const controllerPath: unknown = Reflect.getMetadata(
      PATH_METADATA,
      BankAccountsController,
    );
    expect(controllerPath).toBe('bank-accounts');
  });
});
