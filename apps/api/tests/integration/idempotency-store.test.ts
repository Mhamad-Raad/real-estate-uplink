import { idempotencyKeys } from '@uplink/db';
import { lt } from 'drizzle-orm';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import {
  createPostgresIdempotencyStore,
  pruneIdempotencyKeys,
} from '../../src/shared/infrastructure/postgres-idempotency-store.ts';
import type { IdempotencyClaim } from '../../src/shared/kernel/idempotency.ts';
import { memoryLogger } from '../support/logger.ts';

const { db, close } = connectDatabase(
  { DATABASE_URL: inject('databaseUrl'), DATABASE_POOL_MAX: 5 },
  'api',
  memoryLogger().logger,
);
afterAll(close);

const store = createPostgresIdempotencyStore(() => db);
const times = {
  now: new Date('2026-12-22T10:00:00Z'),
  expiresAt: new Date('2026-12-23T10:00:00Z'),
  staleBefore: new Date('2026-12-22T09:55:00Z'),
};
const request = (key: string, requestHash = 'hash-a') => ({
  scope: 'callbacks:install-1',
  key,
  requestHash,
});

const claimIdOf = (claim: IdempotencyClaim) => {
  if (claim.kind !== 'new') throw new Error(`expected a new claim, got ${claim.kind}`);
  return claim.claimId;
};

describe('Postgres idempotency store', () => {
  it('lets exactly one of many parallel claims win', async () => {
    const claims = await Promise.all(
      Array.from({ length: 10 }, () => store.claim(request('parallel-key'), times)),
    );
    expect(claims.filter((claim) => claim.kind === 'new')).toHaveLength(1);
    expect(claims.filter((claim) => claim.kind === 'in_progress')).toHaveLength(9);
  });

  it('replays a saved answer and refuses a different request', async () => {
    const claimId = claimIdOf(await store.claim(request('saved-key'), times));
    expect(await store.save(claimId, { status: 201, body: { reference: 'CB-1' } })).toBe(true);
    expect(await store.claim(request('saved-key'), times)).toEqual({
      kind: 'replay',
      response: { status: 201, body: { reference: 'CB-1' } },
    });
    expect(await store.claim(request('saved-key', 'hash-b'), times)).toEqual({ kind: 'mismatch' });
  });

  it('frees a key on release and on expiry', async () => {
    await store.release(claimIdOf(await store.claim(request('released-key'), times)));
    const claimId = claimIdOf(await store.claim(request('released-key'), times));
    await store.save(claimId, { status: 201, body: null });
    const expired = { ...times, now: new Date('2026-12-23T10:00:00Z') };
    expect((await store.claim(request('released-key', 'hash-c'), expired)).kind).toBe('new');
  });

  it('takes over a crashed claim, and the old request can no longer touch it', async () => {
    const crashed = claimIdOf(await store.claim(request('crash-key'), times));
    const later = { ...times, staleBefore: new Date('2026-12-22T10:00:00Z') };
    const takeover = claimIdOf(await store.claim(request('crash-key'), later));
    expect(takeover).not.toBe(crashed);
    await store.release(crashed);
    expect(await store.save(crashed, { status: 201, body: null })).toBe(false);
    expect(await store.claim(request('crash-key'), times)).toEqual({ kind: 'in_progress' });
    expect(await store.save(takeover, { status: 201, body: { reference: 'CB-2' } })).toBe(true);
    expect((await store.claim(request('crash-key'), times)).kind).toBe('replay');
  });

  it('keeps scopes apart and stores only a hash of the scope', async () => {
    await store.claim(request('scoped-key'), times);
    const other = await store.claim(
      { ...request('scoped-key'), scope: 'callbacks:install-2' },
      times,
    );
    expect(other.kind).toBe('new');
    const scopes = await db.select({ scope: idempotencyKeys.scope }).from(idempotencyKeys);
    expect(scopes.map((row) => row.scope).join()).not.toContain('install');
  });

  // Other test files write keys to the same database with real dates, so prune only up to this
  // file's fixed expiry and check only what is older than it.
  it('prunes expired answers', async () => {
    const cutoff = new Date(times.expiresAt.getTime() + 1);
    await pruneIdempotencyKeys(db, cutoff);
    const left = await db
      .select({ expiresAt: idempotencyKeys.expiresAt })
      .from(idempotencyKeys)
      .where(lt(idempotencyKeys.expiresAt, cutoff));
    expect(left).toEqual([]);
  });
});
