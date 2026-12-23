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

/** Browsers may call the API only from our own web origins; the mobile app needs no CORS. */
export const allowOrigins = (origins: readonly string[]): MiddlewareHandler<AppEnv> =>
  cors({
    origin: (origin) => (origins.includes(origin) ? origin : null),
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
    exposeHeaders: ['X-Request-Id', 'Retry-After', 'Idempotent-Replayed'],
    credentials: true,
    maxAge: 600,
  });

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

/** Answers 404 as if the route did not exist. Used where a feature is off. */
export const hidden: MiddlewareHandler<AppEnv> = (c) =>
  Promise.resolve(c.json(errorBody('NOT_FOUND', 'No such route', c.var.requestId), 404));
