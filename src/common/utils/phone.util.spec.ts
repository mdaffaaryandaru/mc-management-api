import { phoneVariants } from './phone.util';

describe('phoneVariants', () => {
  it('mengembalikan dua format untuk nomor Indonesia', () => {
    expect(phoneVariants('081234567890')).toEqual(['081234567890', '+6281234567890']);
    expect(phoneVariants('+62 812-3456-7890')).toEqual([
      '+6281234567890',
      '081234567890',
    ]);
    expect(phoneVariants('6281234567890')).toEqual(['6281234567890', '081234567890']);
  });

  it('mengembalikan array kosong untuk input kosong', () => {
    expect(phoneVariants('')).toEqual([]);
    expect(phoneVariants(null)).toEqual([]);
  });
});
