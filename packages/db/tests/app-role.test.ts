import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createDatabase } from '../src/client.ts';
import { auditLog, rateLimits } from '../src/schema/index.ts';

// The API's login: a member of uplink_app, owner of nothing.
const { db, close } = createDatabase({
  url: inject('appDatabaseUrl'),
  maxConnections: 1,
  applicationName: 'uplink-role-test',
  onConnectionError: (error) => {
    throw error;
  },
});
afterAll(close);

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
    ['change the schema', sql`alter table listings add column probe text`],
    ['create a table', sql`create table probe (id int)`],
  ])('cannot %s', async (_what, statement) => {
    const failure: unknown = await db.execute(statement).then(
      () => undefined,
      (error: unknown) => error,
    );
    const cause = failure instanceof Error ? failure.cause : undefined;
    const code = typeof cause === 'object' && cause !== null && 'code' in cause ? cause.code : null;
    // 42501 is PostgreSQL's insufficient_privilege, also raised for "must be owner".
    expect(code).toBe('42501');
  });
});
