import { auditLog, type Database } from '@uplink/db';
import type { AuditLogRepository } from '../application/audit-log-repository.ts';

/** The database or an open transaction: both can insert. */
export type AuditExecutor = Pick<Database, 'insert'>;

export const createDrizzleAuditLog = (executor: AuditExecutor): AuditLogRepository => ({
  append: async (entry) => {
    await executor.insert(auditLog).values(entry);
  },
});
