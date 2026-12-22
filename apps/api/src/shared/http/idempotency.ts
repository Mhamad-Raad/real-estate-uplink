import type { Context, MiddlewareHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { createHash } from 'node:crypto';
import { assertNever } from '../kernel/assert-never.ts';
import type { Clock } from '../kernel/clock.ts';
import type { Transactions } from '../kernel/transactions.ts';
import {
  IdempotencyInProgressError,
  IdempotencyKeyReusedError,
  type IdempotencyStore,
  type SavedResponse,
} from '../kernel/idempotency.ts';
import type { AppEnv } from './app-env.ts';
import { errorBody } from './error-body.ts';

export type IdempotencyOptions = {
  readonly store: IdempotencyStore;
  /** The route's writes and its saved answer run in one of these, so they commit together. */
  readonly transactions: Transactions;
  readonly clock: Clock;
  /** Who the key belongs to, for example `submissions:<install id>`. Keys never cross scopes. */
  readonly scopeOf: (c: Context<AppEnv>) => string;
  readonly ttlSeconds?: number;
  readonly staleSeconds?: number;
};

const KEY = /^[A-Za-z0-9_-]{8,128}$/;
const DAY_SECONDS = 24 * 60 * 60;
// Far longer than any request may take (statements stop after 15 s), so only a crashed request
// is taken over.
const STALE_SECONDS = 5 * 60;
// A retry must be able to try again after these, so they are not saved.
const NOT_SAVED = new Set([408, 409, 425, 429]);

const CONTENTLESS = new Set([101, 204, 205, 304]);

const isContentful = (status: number): status is ContentfulStatusCode =>
  Number.isInteger(status) && status >= 200 && status <= 599 && !CONTENTLESS.has(status);

/** Only JSON answers to requests that will not change on a retry are kept. */
const shouldSave = (response: Response) =>
  isContentful(response.status) &&
  response.status < 500 &&
  !NOT_SAVED.has(response.status) &&
  (response.headers.get('Content-Type') ?? '').startsWith('application/json');

const hashRequest = async (c: Context<AppEnv>) => {
  const { pathname, search } = new URL(c.req.url);
  return createHash('sha256')
    .update(`${c.req.method} ${pathname}${search}\n`)
    .update(await c.req.text())
    .digest('base64url');
};

const readBody = async (response: Response): Promise<unknown> => response.clone().json();

/** Thrown inside the transaction to undo the route's writes when its answer is not kept. */
class NotKept extends Error {
  override readonly name = 'NotKept';
}

const replay = (c: Context<AppEnv>, { status, body }: SavedResponse) => {
  if (!isContentful(status)) throw new Error('Saved idempotent answer has a bad status');
  c.header('Idempotent-Replayed', 'true');
  c.header('Content-Type', 'application/json');
  return c.body(JSON.stringify(body), status);
};

/**
 * Public writes send an `Idempotency-Key` header. The first request with a key runs and its answer
 * is saved; a retry with the same key and body gets the saved answer instead of running again.
 *
 * The route runs in a transaction with the saving of its answer: a write is never kept without
 * its answer, so a retry can never run it twice. When the answer is not kept (a failure, or an
 * answer a retry must not get), the route's writes are undone and the key is freed.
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
    let claimId: string;
    switch (claim.kind) {
      case 'new':
        claimId = claim.claimId;
        break;
      case 'replay':
        return replay(c, claim.response);
      case 'in_progress':
        throw new IdempotencyInProgressError();
      case 'mismatch':
        throw new IdempotencyKeyReusedError();
      default:
        return assertNever(claim);
    }
    try {
      await options.transactions.run(async () => {
        await next();
        if (!shouldSave(c.res)) throw new NotKept();
        await options.store.save(claimId, { status: c.res.status, body: await readBody(c.res) });
      });
    } catch (error) {
      await options.store.release(claimId);
      if (!(error instanceof NotKept)) throw error;
    }
    return undefined;
  };
};
