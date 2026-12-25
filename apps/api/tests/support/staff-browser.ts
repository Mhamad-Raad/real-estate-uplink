import { createHmac } from 'node:crypto';
import { vi } from 'vitest';

type Requester = {
  readonly request: (path: string, init?: RequestInit) => Response | Promise<Response>;
};

export const DASHBOARD = 'https://admin.example.com';

let browsers = 0;

/**
 * Keeps cookies the way a browser would, for one person on the dashboard. Each browser comes
 * from its own address unless one is given, so address limits only bite where a test wants.
 */
export const staffBrowser = (app: Requester, ip?: string) => {
  browsers += 1;
  const address = ip ?? `10.0.${String(Math.floor(browsers / 250))}.${String(browsers % 250)}`;
  const jar = new Map<string, string>();
  const keep = (res: Response) => {
    for (const write of res.headers.getSetCookie()) {
      const [pair = '', ...attributes] = write.split(';');
      const [name = '', value = ''] = pair.trim().split(/=(.*)/s);
      const gone = value === '' || attributes.some((part) => /^\s*max-age=0\s*$/i.test(part));
      if (gone) jar.delete(name);
      else jar.set(name, value);
    }
    return res;
  };
  const cookieHeader = () => [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
  const send = async (method: string, path: string, body?: unknown) =>
    keep(
      await app.request(path, {
        method,
        headers: {
          Origin: DASHBOARD,
          'X-Test-Ip': address,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(jar.size === 0 ? {} : { Cookie: cookieHeader() }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    );
  return {
    jar,
    cookieHeader,
    get: (path: string) => send('GET', path),
    post: (path: string, body: unknown = {}) => send('POST', path, body),
    patch: (path: string, body: unknown) => send('PATCH', path, body),
  };
};

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const fromBase32 = (text: string) => {
  let bits = '';
  for (const letter of text.replace(/=+$/, '').toUpperCase()) {
    bits += BASE32.indexOf(letter).toString(2).padStart(5, '0');
  }
  const bytes = bits.match(/.{8}/g) ?? [];
  return Buffer.from(bytes.map((byte) => parseInt(byte, 2)));
};

/** The code an authenticator app shows now (RFC 6238, 30 s, 6 digits, SHA-1). */
export const totpCode = (totpUri: string, at = Date.now()) => {
  const secret = new URL(totpUri).searchParams.get('secret') ?? '';
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const digest = createHmac('sha1', fromBase32(secret)).update(counter).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(value).padStart(6, '0');
};

/**
 * The next code from the app. A code works once, so the faked clock (`vi.useFakeTimers` with
 * `Date`) is stepped 30 s first.
 */
export const nextCode = (totpUri: string) => {
  vi.setSystemTime(Date.now() + 30_000);
  return totpCode(totpUri);
};

/** The token in a set-password email link. */
export const tokenIn = (text: string) => /#token=([A-Za-z0-9_-]+)/.exec(text)?.[1] ?? '';
