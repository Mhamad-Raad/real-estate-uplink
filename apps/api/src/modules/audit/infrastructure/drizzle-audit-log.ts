import { auditLog } from '@uplink/db';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { AuditLogRepository } from '../application/audit-log-repository.ts';

/** Writes on the open transaction, so an audit row commits with the change it records. */
export const createDrizzleAuditLog = (executor: () => Executor): AuditLogRepository => ({
  append: async (entry) => {
    await executor().insert(auditLog).values(entry);
  },
});
