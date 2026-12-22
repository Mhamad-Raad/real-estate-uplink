import { auditLog, staff } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createAuditTrail } from '../../src/modules/audit/application/audit-trail.ts';
import { createDrizzleAuditLog } from '../../src/modules/audit/infrastructure/drizzle-audit-log.ts';
import { createDrizzleTransactions } from '../../src/shared/infrastructure/drizzle-transactions.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import { memoryLogger } from '../support/logger.ts';

const { db, close } = connectDatabase(
  { DATABASE_URL: inject('databaseUrl'), DATABASE_POOL_MAX: 2 },
  'api',
  memoryLogger().logger,
);
afterAll(close);

const { transactions, executor } = createDrizzleTransactions(db);
const at = new Date('2026-12-22T10:00:00.123Z');
const clock = { now: () => at };

describe('Drizzle audit log', () => {
  it('saves a staff write with its snapshots', async () => {
    const [author] = await db
      .insert(staff)
      .values({ name: 'Audit', email: 'audit@example.com', role: 'admin' })
      .returning({ id: staff.id });
    const actorId = author?.id ?? '';
    const trail = createAuditTrail(createDrizzleAuditLog(executor), clock);
    await trail.recordStaffWrite(
      { actor: { id: actorId, role: 'admin' }, ip: '203.0.113.7', requestId: 'r-1' },
      {
        action: 'setting.update',
        entity: 'setting',
        entityId: 'usdToIqd',
        before: { value: 1310 },
        after: { value: 1320 },
      },
    );
    const rows = await db.select().from(auditLog).where(eq(auditLog.actorId, actorId));
    expect(rows).toEqual([
      {
        id: expect.any(Number) as number,
        actorId,
        action: 'setting.update',
        entity: 'setting',
        entityId: 'usdToIqd',
        before: { value: 1310 },
        after: { value: 1320 },
        ip: '203.0.113.7',
        requestId: 'r-1',
        at,
      },
    ]);
  });

  it('saves the write and its entry together, or neither', async () => {
    await expect(
      transactions.run(async () => {
        await createAuditTrail(createDrizzleAuditLog(executor), clock).recordSystemWrite({
          action: 'listing.archive',
          entity: 'listing',
          entityId: 'rolled-back',
          before: { status: 'sold' },
          after: { status: 'archived' },
        });
        throw new Error('the write failed');
      }),
    ).rejects.toThrow('the write failed');
    const rows = await db.select().from(auditLog).where(eq(auditLog.entityId, 'rolled-back'));
    expect(rows).toEqual([]);
  });
});
