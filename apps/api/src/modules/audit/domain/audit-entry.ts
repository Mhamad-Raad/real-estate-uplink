import { DomainError } from '../../../shared/kernel/errors.ts';

/** A copy of the changed fields, before or after the write. */
export type AuditSnapshot = Readonly<Record<string, unknown>>;

export type AuditEntry = {
  /** Null for changes made by the system (jobs), not by a person. */
  readonly actorId: string | null;
  readonly action: string;
  readonly entity: string;
  readonly entityId: string;
  readonly before: AuditSnapshot | null;
  readonly after: AuditSnapshot | null;
  readonly ip: string | null;
  readonly requestId: string | null;
  readonly at: Date;
};

export class InvalidAuditEntryError extends DomainError {
  readonly code = 'AUDIT_ENTRY_INVALID';
  readonly kind = 'invalid';

  constructor(reason: string) {
    super(`Audit entry is not valid: ${reason}`, { reason });
  }
}

// `<entity>.<verb>`, for example `listing.setPrices` or `area.create`.
const ACTION = /^[a-z][a-zA-Z]*(\.[a-z][a-zA-Z]*)+$/;
const ENTITY = /^[a-z][a-zA-Z]*$/;
const MAX_ID_LENGTH = 128;

/** Checks an entry before it is written. A write that changes nothing is not audited. */
export const createAuditEntry = (entry: AuditEntry): AuditEntry => {
  if (!ACTION.test(entry.action)) throw new InvalidAuditEntryError('action');
  if (!ENTITY.test(entry.entity)) throw new InvalidAuditEntryError('entity');
  if (entry.entityId === '' || entry.entityId.length > MAX_ID_LENGTH) {
    throw new InvalidAuditEntryError('entityId');
  }
  if (entry.before === null && entry.after === null) throw new InvalidAuditEntryError('change');
  return entry;
};
