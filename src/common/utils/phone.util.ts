/**
 * Normalisasi nomor HP Indonesia untuk pencarian akun.
 * Login boleh memakai format apa pun (`08…`, `+628…`, `628…`).
 */
export function phoneVariants(input?: string | null): string[] {
  const clean = (input ?? '').replace(/[\s-]/g, '').trim();
  if (!clean) return [];

  if (clean.startsWith('+62')) return [clean, '0' + clean.slice(3)];
  if (clean.startsWith('62')) return [clean, '0' + clean.slice(2)];
  if (clean.startsWith('0')) return [clean, '+62' + clean.slice(1)];
  return [clean];
}
