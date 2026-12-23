import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import type { AppEnv } from './app-env.ts';
import { errorBody } from './error-body.ts';

/** Largest JSON body the API reads. Files never pass through the API (signed upload links). */
export const MAX_BODY_BYTES = 64 * 1024;

export const limitBody = (): MiddlewareHandler<AppEnv> =>
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (c) =>
      c.json(errorBody('PAYLOAD_TOO_LARGE', 'The request body is too large', c.var.requestId), 413),
  });

const corsFor = (origins: readonly string[], credentials: boolean) =>
  cors({
    origin: (origin) => (origins.includes(origin) ? origin : null),
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
    exposeHeaders: ['X-Request-Id', 'Retry-After', 'Idempotent-Replayed'],
    credentials,
    maxAge: 600,
  });

/** Routes that read the staff session cookie. */
export const isStaffPath = (path: string) =>
  path.startsWith('/v1/staff/') || path === '/v1/docs' || path.startsWith('/v1/docs/');

/**
 * Browsers may call the API only from our own web origins; the mobile app needs no CORS. Only
 * the dashboard may send cookies, and only to staff routes: public routes never read them, so
 * they answer without credentials.
 */
export const allowOrigins = (origins: {
  readonly public: readonly string[];
  readonly dashboard: string;
}): MiddlewareHandler<AppEnv> => {
  const publicCors = corsFor(origins.public, false);
  const staffCors = corsFor([origins.dashboard], true);
  return async (c, next) => (isStaffPath(c.req.path) ? staffCors(c, next) : publicCors(c, next));
};

export const securityHeaders = (): MiddlewareHandler<AppEnv> =>
  secureHeaders({ crossOriginResourcePolicy: 'same-site' });

const WRITES = new Set(['POST', 'PUT', 'PATCH']);

/** Writes must send JSON; anything else is refused before any route reads it. */
export const requireJson = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  const type = c.req.header('Content-Type') ?? '';
  if (WRITES.has(c.req.method) && !/^application\/json(;|$)/i.test(type)) {
    const message = 'Send the body as application/json';
    return c.json(errorBody('UNSUPPORTED_MEDIA_TYPE', message, c.var.requestId), 415);
  }
  await next();
  return undefined;
};

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Cookie sign-in needs a CSRF check: a write must come from one of our dashboard pages. Browsers
 * send `Origin` on every write, so a missing one is refused when the browser says it came from
 * another site (`Sec-Fetch-Site`); tools that send neither have no browser cookies to abuse.
 * SameSite=Lax cookies are the second line.
 */
export const requireOrigin =
  (origins: readonly string[]): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    if (!SAFE.has(c.req.method)) {
      const origin = c.req.header('Origin');
      const site = c.req.header('Sec-Fetch-Site');
      const allowed =
        origin === undefined
          ? site === undefined || site === 'same-origin' || site === 'none'
          : origins.includes(origin);
      if (!allowed) {
        const message = 'Writes must come from the dashboard';
        return c.json(errorBody('ORIGIN_NOT_ALLOWED', message, c.var.requestId), 403);
      }
    }
    await next();
    return undefined;
  };
