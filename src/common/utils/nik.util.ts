import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from 'crypto';

/**
 * NIK tidak pernah disimpan plaintext (PRD §5.1.8, UU PDP):
 * - hash SHA-256 untuk validasi duplikasi,
 * - ciphertext AES-256-GCM untuk pembukaan oleh Super Admin,
 * - versi tersamarkan untuk tampilan tabel.
 */

const ALGO = 'aes-256-gcm';

function keyFrom(secret: string): Buffer {
  return createHash('sha256').update(secret).digest();
}

export function hashNik(nik: string, secret: string): string {
  return createHmac('sha256', secret).update(nik.trim()).digest('hex');
}

export function maskNik(nik: string): string {
  const clean = nik.trim();
  if (clean.length < 8) return '••••';
  return `${clean.slice(0, 4)}${'•'.repeat(clean.length - 8)}${clean.slice(-4)}`;
}

export function encryptNik(nik: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, keyFrom(secret), iv);
  const body = Buffer.concat([
    cipher.update(nik.trim(), 'utf8'),
    cipher.final(),
  ]);
  return [
    iv.toString('base64'),
    cipher.getAuthTag().toString('base64'),
    body.toString('base64'),
  ].join('.');
}

export function decryptNik(payload: string, secret: string): string {
  const [iv, tag, body] = payload.split('.');
  const decipher = createDecipheriv(
    ALGO,
    keyFrom(secret),
    Buffer.from(iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(body, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
