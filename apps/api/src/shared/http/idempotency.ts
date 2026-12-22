import type { Context, MiddlewareHandler } from 'hono';
import { createHash } from 'node:crypto';
import { assertNever } from '../kernel/assert-never.ts';
import type { Clock } from '../kernel/clock.ts';
import {
  IdempotencyInProgressError,
  IdempotencyKeyReusedError,
  type IdempotencyStore,
} from '../kernel/idempotency.ts';
import type { AppEnv } from './app-env.ts';
import { errorBody } from './error-body.ts';

export type IdempotencyOptions = {
  readonly store: IdempotencyStore;
  readonly clock: Clock;
  /** Who the key belongs to, for example `submissions:<install id>`. Keys never cross scopes. */
  readonly scopeOf: (c: Context<AppEnv>) => string;
  readonly ttlSeconds?: number;
  readonly staleSeconds?: number;
};

const KEY = /^[A-Za-z0-9_-]{8,128}$/;
const DAY_SECONDS = 24 * 60 * 60;
const STALE_SECONDS = 60;
// A retry must be able to try again after these, so they are not saved.
const NOT_SAVED = new Set([408, 409, 425, 429]);

const shouldSave = (status: number) => status < 500 && !NOT_SAVED.has(status);

const hashRequest = async (c: Context<AppEnv>) =>
  createHash('sha256')
    .update(`${c.req.method} ${c.req.path}\n`)
    .update(await c.req.text())
    .digest('base64url');

const readBody = async (response: Response): Promise<unknown> => {
  const text = await response.clone().text();
  return text === '' ? null : (JSON.parse(text) as unknown);
};

const replay = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Idempotent-Replayed': 'true' },
  });

/**
 * Public writes send an `Idempotency-Key` header. The first request with a key runs and its answer
 * is saved; a retry with the same key and body gets the saved answer instead of running again.
 */
export const idempotent = (options: IdempotencyOptions): MiddlewareHandler<AppEnv> => {
  const ttl = (options.ttlSeconds ?? DAY_SECONDS) * 1000;
  const stale = (options.staleSeconds ?? STALE_SECONDS) * 1000;
  return async (c, next) => {
    const key = c.req.header('Idempotency-Key');
    if (key === undefined || !KEY.test(key)) {
      const message = 'Send an Idempotency-Key header of 8 to 128 letters, digits, - or _';
      return c.json(errorBody('IDEMPOTENCY_KEY_REQUIRED', message, c.var.requestId), 400);
    }
    const scope = options.scopeOf(c);
    const now = options.clock.now();
    const claim = await options.store.claim(
      { scope, key, requestHash: await hashRequest(c) },
      {
        now,
        expiresAt: new Date(now.getTime() + ttl),
        staleBefore: new Date(now.getTime() - stale),
      },
    );
    switch (claim.kind) {
      case 'new':
        break;
      case 'replay':
        return replay(claim.response.status, claim.response.body);
      case 'in_progress':
        throw new IdempotencyInProgressError();
      case 'mismatch':
        throw new IdempotencyKeyReusedError();
      default:
        return assertNever(claim);
    }
    await next();
    if (shouldSave(c.res.status)) {
      await options.store.save(scope, key, { status: c.res.status, body: await readBody(c.res) });
    } else {
      await options.store.release(scope, key);
    }
    return undefined;
  };
};
