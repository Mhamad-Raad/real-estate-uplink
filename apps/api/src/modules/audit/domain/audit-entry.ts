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

// Personal data is deleted on request and after 24 months (PLAN §10), but audit rows are never
// changed. So snapshots keep only that such a field was there, never its value.
const PERSONAL_FIELDS = new Set([
  'name',
  'ownerName',
  'phone',
  'ownerPhone',
  'email',
  'notes',
  'internalNotes',
  'preferredTime',
]);
export const PERSONAL_VALUE = '[personal]';

const maskField = ([key, field]: [string, unknown]): [string, unknown] => [
  key,
  PERSONAL_FIELDS.has(key) && field !== null && field !== undefined ? PERSONAL_VALUE : mask(field),
];

function mask(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(mask);
  if (typeof value !== 'object' || value === null || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).map(maskField));
}

const maskSnapshot = (snapshot: AuditSnapshot | null): AuditSnapshot | null =>
  snapshot === null ? null : Object.fromEntries(Object.entries(snapshot).map(maskField));

/** Checks an entry before it is written, and masks personal fields. It needs a before or after. */
export const createAuditEntry = (entry: AuditEntry): AuditEntry => {
  if (!ACTION.test(entry.action)) throw new InvalidAuditEntryError('action');
  if (!ENTITY.test(entry.entity)) throw new InvalidAuditEntryError('entity');
  if (entry.entityId === '' || entry.entityId.length > MAX_ID_LENGTH) {
    throw new InvalidAuditEntryError('entityId');
  }
  if (entry.before === null && entry.after === null) throw new InvalidAuditEntryError('change');
  return { ...entry, before: maskSnapshot(entry.before), after: maskSnapshot(entry.after) };
};
