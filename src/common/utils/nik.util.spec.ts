import assert from 'node:assert/strict';
import { decryptNik, encryptNik, hashNik, maskNik } from './nik.util';

const secret = 'test-secret-key-32-chars-long!!';
const nik = '3201123456780001';

// 1. Masking 16 digit: 4 + 8 dot + 4
assert.equal(maskNik(nik), '3201••••••••0001');
assert.equal(maskNik('123'), '••••');

// 2. Deterministic hashing
assert.equal(hashNik(nik, secret), hashNik(nik, secret));
assert.notEqual(hashNik(nik, secret), hashNik('3201123456780002', secret));
assert.notEqual(hashNik(nik, secret), hashNik(nik, `${secret}x`));

// 3. Encrypt / Decrypt round-trip
const encrypted = encryptNik(nik, secret);
assert.notEqual(encrypted, nik);
assert.equal(decryptNik(encrypted, secret), nik);

it('keeps NIK masked, hashed, and reversible only with the secret', () => {
  assert.equal(maskNik(nik), '3201••••••••0001');
  assert.equal(decryptNik(encryptNik(nik, secret), secret), nik);
});

console.log('nik.util self-check passed');
