import { createDatabase, listings, media } from '@uplink/db';
import { createScratchDatabase } from '@uplink/db/testing';
import { eq, sql } from 'drizzle-orm';
import type { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { MediaRuleError } from '../../src/modules/media/domain/media-errors.ts';
import {
  createJobQueue,
  ensureMediaQueues,
} from '../../src/modules/media/infrastructure/pg-boss-media-jobs.ts';
import { VersionConflictError } from '../../src/shared/kernel/errors.ts';
import { memoryLogger } from '../support/logger.ts';
import { mediaWriters } from '../support/media-writers.ts';
import { addStaff } from '../support/route-database.ts';

const WRITERS = 'uplink-media-writers-test';

type Connection = ReturnType<typeof createDatabase>;
let writers: Connection;
let observer: Connection;
let boss: PgBoss;
let houses: ReturnType<typeof mediaWriters>;

beforeAll(async () => {
  const { appUrl: url } = await createScratchDatabase(inject('ownerUrl'), 'media_locks');
  const connect = (applicationName: string, maxConnections: number) =>
    createDatabase({
      url,
      maxConnections,
      applicationName,
      onConnectionError: (error) => {
        throw error;
      },
    });
  writers = connect(WRITERS, 12);
  observer = connect('uplink-media-observer-test', 2);
  await addStaff(observer.db);
  boss = createJobQueue({ url, service: 'api', logger: memoryLogger().logger });
  await boss.start();
  await ensureMediaQueues(boss);
  houses = mediaWriters(writers.db, boss);
});

afterAll(async () => {
  await boss.stop({ graceful: false });
  await writers.close();
  await observer.close();
});

/** Refused by a rule because another write came first; anything else, a deadlock above all, fails. */
const isLostRace = (reason: unknown) =>
  reason instanceof VersionConflictError || reason instanceof MediaRuleError;

const failuresOf = (results: readonly PromiseSettledResult<unknown>[]) =>
  results.flatMap((result) =>
    result.status === 'rejected' && !isLostRace(result.reason) ? [result.reason as unknown] : [],
  );

const waitingWriters = async () => {
  const { rows } = await observer.db.execute<{ waiting: number }>(
    sql`select count(*)::int as waiting from pg_stat_activity
        where application_name = ${WRITERS} and datname = current_database()
          and wait_event_type = 'Lock'`,
  );
  return rows[0]?.waiting;
};

const freeFiles = (listingId: string) =>
  observer.db
    .select({ id: media.id })
    .from(media)
    .where(eq(media.listingId, listingId))
    .for('update', { skipLocked: true });

describe('writes to the files of one house', () => {
  it('all wait for the house while they hold none of its files', async () => {
    const { listingId, writes } = await houses.houseWithWrites();
    const total = await observer.db.$count(media, eq(media.listingId, listingId));
    const running = await observer.db.transaction(async (tx) => {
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
      const { writes } = await houses.houseWithWrites();
      const turned = [...writes.slice(round), ...writes.slice(0, round)];
      expect(failuresOf(await Promise.allSettled(turned.map((write) => write())))).toEqual([]);
    }
  });
});
