import { idempotencyKeys } from '@uplink/db';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import {
  createPostgresIdempotencyStore,
  pruneIdempotencyKeys,
} from '../../src/shared/infrastructure/postgres-idempotency-store.ts';
import { memoryLogger } from '../support/logger.ts';

const { db, close } = connectDatabase(
  { DATABASE_URL: inject('databaseUrl'), DATABASE_POOL_MAX: 5 },
  'api',
  memoryLogger().logger,
);
afterAll(close);

const store = createPostgresIdempotencyStore(db);
const now = new Date('2026-12-22T10:00:00Z');
const times = {
  now,
  expiresAt: new Date('2026-12-23T10:00:00Z'),
  staleBefore: new Date('2026-12-22T09:59:00Z'),
};
const request = (key: string, requestHash = 'hash-a') => ({
  scope: 'callbacks:i-1',
  key,
  requestHash,
});

describe('Postgres idempotency store', () => {
  it('lets exactly one of many parallel claims win', async () => {
    const claims = await Promise.all(
      Array.from({ length: 10 }, () => store.claim(request('parallel-key'), times)),
    );
    expect(claims.filter((claim) => claim.kind === 'new')).toHaveLength(1);
    expect(claims.filter((claim) => claim.kind === 'in_progress')).toHaveLength(9);
  });

  it('replays a saved answer and refuses a different request', async () => {
    await store.claim(request('saved-key'), times);
    await store.save('callbacks:i-1', 'saved-key', { status: 201, body: { reference: 'CB-1' } });
    expect(await store.claim(request('saved-key'), times)).toEqual({
      kind: 'replay',
      response: { status: 201, body: { reference: 'CB-1' } },
    });
    expect(await store.claim(request('saved-key', 'hash-b'), times)).toEqual({ kind: 'mismatch' });
  });

  it('frees a key on release, on expiry and when its request crashed', async () => {
    await store.claim(request('released-key'), times);
    await store.release('callbacks:i-1', 'released-key');
    expect((await store.claim(request('released-key'), times)).kind).toBe('new');

    const later = new Date('2026-12-22T10:02:00Z');
    const crashed = {
      now: later,
      expiresAt: times.expiresAt,
      staleBefore: new Date('2026-12-22T10:01:00Z'),
    };
    expect((await store.claim(request('released-key'), crashed)).kind).toBe('new');

    await store.save('callbacks:i-1', 'released-key', { status: 201, body: null });
    const expired = { ...times, now: new Date('2026-12-23T10:00:00Z') };
    expect((await store.claim(request('released-key', 'hash-c'), expired)).kind).toBe('new');
  });

  it('keeps scopes apart', async () => {
    await store.claim(request('scoped-key'), times);
    const other = await store.claim({ ...request('scoped-key'), scope: 'callbacks:i-2' }, times);
    expect(other.kind).toBe('new');
  });

  it('prunes expired answers', async () => {
    await pruneIdempotencyKeys(db, new Date('2026-12-25T00:00:00Z'));
    expect(await db.select().from(idempotencyKeys)).toEqual([]);
  });
});
