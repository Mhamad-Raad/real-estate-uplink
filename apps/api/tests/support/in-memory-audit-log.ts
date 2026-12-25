import type { AuditLogRepository } from '../../src/modules/audit/application/audit-log-repository.ts';
import type { AuditEntry } from '../../src/modules/audit/domain/audit-entry.ts';

export class InMemoryAuditLog implements AuditLogRepository {
  readonly entries: AuditEntry[] = [];

  readonly append = (entry: AuditEntry) => {
    this.entries.push(entry);
    return Promise.resolve();
  };
}
