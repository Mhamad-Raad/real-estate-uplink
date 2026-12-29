import { sql } from 'drizzle-orm';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createDatabase } from '../src/client.ts';

const errors: Error[] = [];
const { db, close } = createDatabase({
  url: inject('appDatabaseUrl'),
  maxConnections: 1,
  applicationName: 'uplink-client-test',
  onConnectionError: (error) => errors.push(error),
  idleInTransactionMs: 200,
});
afterAll(close);

// An `error` event nobody listens to would end the process; here it fails the whole test run.
describe('a connection the server ends', () => {
  it('fails the work that held it, is reported, and leaves the pool working', async () => {
    const work = db.transaction(async (tx) => {
      await tx.execute(sql`select 1`);
      await sleep(1000);
      await tx.execute(sql`select 1`);
    });
    await expect(work).rejects.toThrow();
    expect(errors.length).toBeGreaterThan(0);
    const { rows } = await db.execute<{ one: number }>(sql`select 1 as one`);
    expect(rows).toEqual([{ one: 1 }]);
  });
});
