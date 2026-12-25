import type { MiddlewareHandler } from 'hono';
import { etag } from 'hono/etag';
import type { AppEnv } from './app-env.ts';

/** How long apps and proxies may reuse a public answer before asking again. */
export const PUBLIC_MAX_AGE_SECONDS = 60;

const tagged = etag();

/**
 * Public answers that change rarely: an ETag, so an app that asks again with `If-None-Match` gets
 * an empty 304, and a short shared cache time. Error answers are never cached.
 */
export const publicCache = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  await tagged(c, async () => {
    await next();
    if (c.res.ok) c.header('Cache-Control', `public, max-age=${PUBLIC_MAX_AGE_SECONDS}`);
  });
};
