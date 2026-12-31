import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createDatabase } from '../src/client.ts';
import { auditLog, backupRuns, backupWatch, rateLimits } from '../src/schema/index.ts';

const connect = (url: string) =>
  createDatabase({
    url,
    maxConnections: 1,
    applicationName: 'uplink-role-test',
    onConnectionError: (error) => {
      throw error;
    },
  });
// The API's login: a member of the app role, owner of nothing.
const { db, close } = connect(inject('appDatabaseUrl'));
const owner = connect(inject('databaseUrl'));
afterAll(async () => {
  await close();
  await owner.close();
});

/** The PostgreSQL error code of a failed call, from the error or the query error's cause. */
const codeOf = async (call: Promise<unknown>) => {
  const failure: unknown = await call.then(
    () => undefined,
    (error: unknown) => error,
  );
  for (const candidate of [failure instanceof Error ? failure.cause : undefined, failure]) {
    if (typeof candidate === 'object' && candidate !== null && 'code' in candidate) {
      return candidate.code;
    }
  }
  return null;
};

const entry = {
  action: 'setting.update',
  entity: 'setting',
  entityId: 'role-test',
  after: { value: 1 },
} as const;

describe('the API database role', () => {
  it('reads and writes ordinary rows', async () => {
    const window = new Date('2026-12-23T10:00:00Z');
    await db
      .insert(rateLimits)
      .values({ key: 'role-test', windowStart: window, hits: 1, expiresAt: window });
    await expect(
      db.delete(rateLimits).where(sql`${rateLimits.key} = 'role-test'`),
    ).resolves.toBeDefined();
  });

  it('adds to the audit log and reads it', async () => {
    await db.insert(auditLog).values(entry);
    expect(await db.$count(auditLog, sql`${auditLog.entityId} = 'role-test'`)).toBe(1);
  });

  it.each([
    ['update audit rows', sql`update audit_log set action = 'setting.hide'`],
    ['delete audit rows', sql`delete from audit_log`],
    ['empty the audit log', sql`truncate audit_log`],
    [
      'turn off the audit trigger',
      sql`alter table audit_log disable trigger audit_log_append_only`,
    ],
    ['drop the audit trigger', sql`drop trigger audit_log_append_only on audit_log`],
    ['drop the audit log', sql`drop table audit_log`],
    ['add a backup run', sql`insert into backup_runs (started_at, succeeded) values (now(), true)`],
    ['change a backup run', sql`update backup_runs set succeeded = true`],
    ['delete backup runs', sql`delete from backup_runs`],
    ['change the schema', sql`alter table listings add column probe text`],
    ['create a table', sql`create table probe (id int)`],
    [
      'replace the audit trigger function',
      sql`create or replace function audit_log_refuse_change() returns trigger language plpgsql as $$ begin return new; end; $$`,
    ],
  ])('cannot %s', async (_what, statement) => {
    const code = await codeOf(db.execute(statement));
    // 42501 is PostgreSQL's insufficient_privilege, also raised for "must be owner".
    expect(code).toBe('42501');
  });

  it('reads the backup runs', async () => {
    await expect(db.select().from(backupRuns)).resolves.toEqual([]);
  });

  it('keeps the state of the backup watch', async () => {
    await db.insert(backupWatch).values({ state: { probe: 1 } });
    await db.update(backupWatch).set({ state: { probe: 2 } });
    expect(await db.select({ state: backupWatch.state }).from(backupWatch)).toEqual([
      { state: { probe: 2 } },
    ]);
    expect(await codeOf(db.insert(backupWatch).values({ id: 2, state: {} }))).toBe('23514');
    await db.delete(backupWatch);
  });

  it('reads and writes the tables later migrations add', async () => {
    await owner.db.execute(sql`create table later_table (id int primary key)`);
    await db.execute(sql`insert into later_table values (1)`);
    const rows = await db.execute<{ id: number }>(sql`select id from later_table`);
    expect(rows.rows).toEqual([{ id: 1 }]);
  });

  it('is the only kind of login that may connect, besides the owner', async () => {
    await owner.db.execute(sql`create role outsider_test login password 'outsider-test'`);
    const url = new URL(inject('appDatabaseUrl'));
    url.username = 'outsider_test';
    url.password = 'outsider-test';
    const outsider = connect(url.toString());
    const code = await codeOf(outsider.db.execute(sql`select 1`));
    await outsider.close();
    expect(code).toBe('42501');
  });
});
