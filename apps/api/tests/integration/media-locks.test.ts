import { listings, media } from '@uplink/db';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MediaRuleError } from '../../src/modules/media/domain/media-errors.ts';
import { VersionConflictError } from '../../src/shared/kernel/errors.ts';
import { mediaWriterDatabase } from '../support/media-writers.ts';

let env: Awaited<ReturnType<typeof mediaWriterDatabase>>;

beforeAll(async () => {
  env = await mediaWriterDatabase('media_locks');
});

afterAll(async () => {
  await env.close();
});

/** Refused by a rule because another write came first; anything else, a deadlock above all, fails. */
const isLostRace = (reason: unknown) =>
  reason instanceof VersionConflictError || reason instanceof MediaRuleError;

const failuresOf = (results: readonly PromiseSettledResult<unknown>[]) =>
  results.flatMap((result) =>
    result.status === 'rejected' && !isLostRace(result.reason) ? [result.reason as unknown] : [],
  );

const waitingWriters = async () => {
  const { rows } = await env.db.execute<{ waiting: number }>(
    sql`select count(*)::int as waiting from pg_stat_activity
        where application_name = ${env.application} and datname = current_database()
          and wait_event_type = 'Lock'`,
  );
  return rows[0]?.waiting;
};

const freeFiles = (listingId: string) =>
  env.db
    .select({ id: media.id })
    .from(media)
    .where(eq(media.listingId, listingId))
    .for('update', { skipLocked: true });

describe('writes to the files of one house', () => {
  it('all wait for the house while they hold none of its files', async () => {
    const { listingId, writes } = await env.houseWithWrites();
    const total = await env.db.$count(media, eq(media.listingId, listingId));
    const running = await env.db.transaction(async (tx) => {
      await tx.select().from(listings).where(eq(listings.id, listingId)).for('no key update');
      const started = Promise.allSettled(writes.map((write) => write()));
      await expect.poll(waitingWriters, { timeout: 10_000 }).toBe(writes.length);
      expect(await freeFiles(listingId)).toHaveLength(total);
      return { started };
    });
    expect(failuresOf(await running.started)).toEqual([]);
  });

  it('never deadlock when they all run at once', async () => {
    for (let round = 0; round < 8; round += 1) {
      const { writes } = await env.houseWithWrites();
      const turned = [...writes.slice(round), ...writes.slice(0, round)];
      expect(failuresOf(await Promise.allSettled(turned.map((write) => write())))).toEqual([]);
    }
  });
});
