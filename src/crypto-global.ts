import { webcrypto } from 'node:crypto';

// mongodb driver memakai global `crypto` (WebCrypto) yang belum tersedia di Node lama.
if (!globalThis.crypto) {
  Object.defineProperty(globalThis, 'crypto', {
    value: webcrypto,
    configurable: true,
    writable: true,
  });
}
