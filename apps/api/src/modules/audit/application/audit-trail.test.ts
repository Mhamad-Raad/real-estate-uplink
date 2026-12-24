import { describe, expect, it } from 'vitest';
import { InMemoryAuditLog } from '../../../../tests/support/in-memory-audit-log.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { createAuditTrail, type AuditChange } from './audit-trail.ts';

const now = new Date('2026-12-22T10:00:00Z');
const clock = { now: () => now };
const context: StaffContext = {
  actor: { id: 'staff-1', role: 'agent' },
  ip: '203.0.113.7',
  requestId: 'r-1',
};
const change: AuditChange = {
  action: 'area.rename',
  entity: 'area',
  entityId: 'area-1',
  before: { title: 'Old' },
  after: { title: 'New' },
};

describe('audit trail', () => {
  it('records who changed what, from where and when', async () => {
    const log = new InMemoryAuditLog();
    await createAuditTrail(log, clock).recordStaffWrite(context, change);
    expect(log.entries).toEqual([
      { ...change, actorId: 'staff-1', ip: '203.0.113.7', requestId: 'r-1', at: now },
    ]);
  });

  it('records a system change with no person behind it', async () => {
    const log = new InMemoryAuditLog();
    await createAuditTrail(log, clock).recordSystemWrite(change);
    expect(log.entries).toEqual([{ ...change, actorId: null, ip: null, requestId: null, at: now }]);
  });

  it('records a request with nobody signed in, with where it came from', async () => {
    const log = new InMemoryAuditLog();
    await createAuditTrail(log, clock).recordAnonymousWrite(
      { ip: '203.0.113.7', requestId: 'r-2' },
      change,
    );
    expect(log.entries).toEqual([
      { ...change, actorId: null, ip: '203.0.113.7', requestId: 'r-2', at: now },
    ]);
  });

  it('writes nothing for a bad entry', async () => {
    const log = new InMemoryAuditLog();
    const trail = createAuditTrail(log, clock);
    await expect(trail.recordStaffWrite(context, { ...change, action: 'rename' })).rejects.toThrow(
      'not valid: action',
    );
    expect(log.entries).toEqual([]);
  });

  it('passes a storage failure on to the use case', async () => {
    const failing = { append: () => Promise.reject(new Error('database down')) };
    await expect(createAuditTrail(failing, clock).recordSystemWrite(change)).rejects.toThrow(
      'database down',
    );
  });
});
