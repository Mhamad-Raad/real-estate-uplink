import type { Clock } from '../../../shared/kernel/clock.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { createAuditEntry, type AuditSnapshot } from '../domain/audit-entry.ts';
import type { AuditLogRepository } from './audit-log-repository.ts';

export type AuditChange = {
  readonly action: string;
  readonly entity: string;
  readonly entityId: string;
  readonly before: AuditSnapshot | null;
  readonly after: AuditSnapshot | null;
};

export type AuditTrail = {
  /** Records a write by a staff member. */
  readonly recordStaffWrite: (context: StaffContext, change: AuditChange) => Promise<void>;
  /** Records a write made by a job, with no person behind it. */
  readonly recordSystemWrite: (change: AuditChange) => Promise<void>;
};

/** Every staff write goes through here: one entry with who, what, from where and when. */
export const createAuditTrail = (repository: AuditLogRepository, clock: Clock): AuditTrail => ({
  recordStaffWrite: async (context, change) =>
    repository.append(
      createAuditEntry({
        ...change,
        actorId: context.actor.id,
        ip: context.ip,
        requestId: context.requestId,
        at: clock.now(),
      }),
    ),
  recordSystemWrite: async (change) =>
    repository.append(
      createAuditEntry({ ...change, actorId: null, ip: null, requestId: null, at: clock.now() }),
    ),
});
