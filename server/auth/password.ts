/**
 * Password hashing with scrypt (node:crypto) — SERVER-SIDE ONLY.
 * Stored format: scrypt$N$r$p$<salt base64url>$<hash base64url>
 */
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import { ApiError } from '../api/errors.ts';

const N = 32768;
const R = 8;
const P = 1;
const KEYLEN = 64;
const MAXMEM = 128 * N * R * 2;

function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  const opts: ScryptOptions = { N: n, r, p, maxmem: Math.max(MAXMEM, 128 * n * r * 2) };
  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, KEYLEN, opts, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [n, r, p] = parts.slice(1, 4).map(Number);
  if (![n, r, p].every(Number.isSafeInteger) || n > 1 << 20) return false;
  const expected = Buffer.from(parts[5], 'base64url');
  const actual = await derive(password, Buffer.from(parts[4], 'base64url'), n, r, p);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** A hash of nothing in particular — verified against when an email is unknown, to keep timing uniform. */
let dummy: Promise<string> | null = null;
export function dummyHash(): Promise<string> {
  dummy ??= hashPassword(randomBytes(24).toString('base64url'));
  return dummy;
}

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

/** Throws VALIDATION_ERROR when a new password is not acceptable. */
export function checkPasswordPolicy(password: string, email: string, field = 'newPassword'): void {
  const issue = (text: string) => { throw new ApiError('VALIDATION_ERROR', 'Choose a stronger password.', [{ field, issue: text }]); };
  if (typeof password !== 'string') issue('must be text');
  if (password.length < PASSWORD_MIN) issue(`must be at least ${PASSWORD_MIN} characters`);
  if (password.length > PASSWORD_MAX) issue(`must be at most ${PASSWORD_MAX} characters`);
  if (new Set(password).size < 5) issue('must use more different characters');
  const local = email.split('@')[0]?.toLowerCase() ?? '';
  if (local.length >= 4 && password.toLowerCase().includes(local)) issue('must not contain your email address');
}

/** Random password for provisioning (shown once, never stored in plain text). */
export function generatePassword(length = 20): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_';
  const bytes = randomBytes(length * 2);
  let out = '';
  for (let i = 0; i < bytes.length && out.length < length; i++) {
    if (bytes[i] < 256 - (256 % alphabet.length)) out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}
