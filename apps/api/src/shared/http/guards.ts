import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import type { AppEnv } from './app-env.ts';
import { errorBody } from './error-body.ts';

/** Largest JSON body the API reads. Files never pass through the API (signed upload links). */
export const MAX_BODY_BYTES = 64 * 1024;

/** A write that may send more: `path` matches the whole path of the request. */
export type LargeBody = {
  readonly method: string;
  readonly path: RegExp;
  readonly maxBytes: number;
};

const limitTo = (maxSize: number): MiddlewareHandler<AppEnv> =>
  bodyLimit({
    maxSize,
    onError: (c) =>
      c.json(errorBody('PAYLOAD_TOO_LARGE', 'The request body is too large', c.var.requestId), 413),
  });

export const limitBody = (larger: readonly LargeBody[] = []): MiddlewareHandler<AppEnv> => {
  const usual = limitTo(MAX_BODY_BYTES);
  const others = larger.map((body) => ({ ...body, limit: limitTo(body.maxBytes) }));
  return (c, next) => {
    const other = others.find(
      ({ method, path }) => method === c.req.method && path.test(c.req.path),
    );
    return (other?.limit ?? usual)(c, next);
  };
};

const corsFor = (origins: readonly string[]) =>
  cors({
    origin: (origin) => (origins.includes(origin) ? origin : null),
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
    exposeHeaders: ['X-Request-Id', 'Retry-After', 'Idempotent-Replayed'],
    credentials: false,
    maxAge: 600,
  });

/** Routes that read the staff session cookie. */
export const isStaffPath = (path: string) =>
  path.startsWith('/v1/staff/') || path === '/v1/docs' || path.startsWith('/v1/docs/');

/**
 * Browsers may read public routes only from our own web origins, without cookies; the mobile app
 * needs no CORS. Staff routes get no CORS at all: the dashboard serves them under its own host
 * (same origin), so no other page may read them or send them cookies.
 */
export const allowOrigins = (publicOrigins: readonly string[]): MiddlewareHandler<AppEnv> => {
  const publicCors = corsFor(publicOrigins);
  return async (c, next) => {
    if (isStaffPath(c.req.path)) {
      await next();
      return;
    }
    await publicCors(c, next);
  };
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
