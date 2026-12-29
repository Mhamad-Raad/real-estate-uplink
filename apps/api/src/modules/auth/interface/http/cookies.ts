import type { Context } from 'hono';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import type { AuthCookies, CookieWrites, SessionRead } from '../../application/ports.ts';

export const cookiesOf = <E extends AppEnv>(c: Context<E>): AuthCookies => ({
  header: c.req.header('Cookie') ?? null,
});

/**
 * The dashboard's server renders send `X-Session-Refresh: off`: they cannot pass a refreshed cookie
 * on, so a refresh would move the session's end in the database but not in the browser. Anyone may
 * send it; it only keeps the session's end where it was.
 */
export const sessionReadOf = <E extends AppEnv>(c: Context<E>): SessionRead => ({
  refresh: c.req.header('X-Session-Refresh')?.toLowerCase() !== 'off',
});

/** Passes the auth library's cookies to the browser; they stay set on an error answer too. */
export const sendCookies = <E extends AppEnv>(c: Context<E>, writes: CookieWrites) => {
  for (const write of writes) c.header('Set-Cookie', write, { append: true });
  if (writes.length > 0) c.header('Cache-Control', 'no-store');
};

export const requestMetaOf = <E extends AppEnv>(c: Context<E>) => ({
  ip: c.var.clientIp,
  requestId: c.var.requestId,
  userAgent: c.req.header('User-Agent')?.slice(0, 300) ?? null,
});
