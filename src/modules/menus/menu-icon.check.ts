/**
 * Cek mandiri: DTO menu menerima `icon` (dipakai form Menu Navigasi).
 * Jalankan: npx ts-node src/modules/menus/menu-icon.check.ts
 */
import assert from 'assert';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateMenuDto } from './dtos/menu.dto';

void (async () => {
  const ok = plainToInstance(UpdateMenuDto, {
    title: 'Kamar',
    icon: 'house-door',
  });
  assert.equal((await validate(ok)).length, 0, 'UpdateMenuDto menerima icon');

  const tooLong = plainToInstance(UpdateMenuDto, {
    title: 'Kamar',
    icon: 'x'.repeat(61),
  });
  assert.ok((await validate(tooLong)).length > 0, 'icon > 60 karakter ditolak');

  console.log('menu-icon.check OK');
})();
