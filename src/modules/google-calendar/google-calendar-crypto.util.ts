import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'crypto';

const ALGO = 'aes-256-gcm';

function deriveAesKey(secret: string): Buffer {
  return createHash('sha256').update(secret).digest();
}

export function encryptGoogleToken(plaintext: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, deriveAesKey(secret), iv);
  const body = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  return [
    iv.toString('base64'),
    cipher.getAuthTag().toString('base64'),
    body.toString('base64'),
  ].join('.');
}

export function decryptGoogleToken(payload: string, secret: string): string {
  const parts = payload.split('.');
  if (parts.length !== 3) {
    throw new Error('Format token terenkripsi tidak valid.');
  }
  const [ivB64, tagB64, bodyB64] = parts;
  const decipher = createDecipheriv(
    ALGO,
    deriveAesKey(secret),
    Buffer.from(ivB64, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(bodyB64, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

export interface GoogleOAuthStatePayload {
  userId: string;
  frontendOrigin: string;
  popup: boolean;
  nonce: string;
  exp: number;
}

export function signGoogleOAuthState(
  payload: GoogleOAuthStatePayload,
  secret: string,
): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyGoogleOAuthState(
  stateToken: string,
  secret: string,
): GoogleOAuthStatePayload | null {
  const parts = stateToken.split('.');
  if (parts.length !== 2) return null;
  const [encoded, receivedSig] = parts;
  if (!encoded || !receivedSig) return null;

  const expectedSig = createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  const bufA = Buffer.from(receivedSig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<GoogleOAuthStatePayload>;
    if (
      typeof parsed.userId !== 'string' ||
      !parsed.userId ||
      typeof parsed.frontendOrigin !== 'string' ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return {
      userId: parsed.userId,
      frontendOrigin: parsed.frontendOrigin,
      popup: Boolean(parsed.popup),
      nonce: typeof parsed.nonce === 'string' ? parsed.nonce : '',
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}
