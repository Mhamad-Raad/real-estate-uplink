import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// The same codes the auth library and every authenticator app use (RFC 6238): SHA-1, 30 s,
// six digits, the step before and after also accepted.
const PERIOD_MS = 30_000;
const DIGITS = 6;
const STEPS_AROUND = 1;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const toBase32 = (bytes: Buffer) => {
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  const groups = bits.match(/.{1,5}/g) ?? [];
  return groups.map((group) => BASE32[parseInt(group.padEnd(5, '0'), 2)] ?? '').join('');
};

const codeAt = (key: Buffer, counter: number) => {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', key).update(message).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return String(value).padStart(DIGITS, '0');
};

/** A new secret, as the library makes them: text whose UTF-8 bytes are the key. */
export const newTotpSecret = () => randomBytes(24).toString('base64url');

export const verifyTotp = (secret: string, code: string, now: number) => {
  const key = Buffer.from(secret, 'utf8');
  const step = Math.floor(now / PERIOD_MS);
  let matched = false;
  for (let offset = -STEPS_AROUND; offset <= STEPS_AROUND; offset += 1) {
    const expected = Buffer.from(codeAt(key, step + offset));
    const given = Buffer.from(code);
    matched = (given.length === expected.length && timingSafeEqual(given, expected)) || matched;
  }
  return matched;
};

/** The `otpauth://` link for the QR code, in the library's format. */
export const totpUri = (issuer: string, account: string, secret: string) => {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const params = new URLSearchParams({
    secret: toBase32(Buffer.from(secret, 'utf8')),
    issuer,
    digits: String(DIGITS),
    period: String(PERIOD_MS / 1000),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
};
