import type { AuditEntry } from '../domain/audit-entry.ts';

/**
 * Where audit entries are kept. Rows are only ever added. A use case should hand in an adapter
 * bound to the same transaction as its write, so a change and its entry are saved together.
 */
export type AuditLogRepository = {
  readonly append: (entry: AuditEntry) => Promise<void>;
};
