import type { Context } from 'hono';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import type { AuthCookies, CookieWrites } from '../../application/ports.ts';

export const cookiesOf = <E extends AppEnv>(c: Context<E>): AuthCookies => ({
  header: c.req.header('Cookie') ?? null,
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
