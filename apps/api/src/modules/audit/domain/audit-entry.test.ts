import { describe, expect, it } from 'vitest';
import { createAuditEntry, InvalidAuditEntryError, type AuditEntry } from './audit-entry.ts';
import { PRIVATE_VALUE } from './audit-mask.ts';

const entry: AuditEntry = {
  actorId: 'staff-1',
  action: 'listing.setPrices',
  entity: 'listing',
  entityId: 'listing-1',
  before: { ourPrice: 100 },
  after: { ourPrice: 90 },
  ip: '203.0.113.7',
  requestId: 'r-1',
  at: new Date('2026-12-22T10:00:00Z'),
};

describe('createAuditEntry', () => {
  it('accepts a valid entry as it is', () => {
    expect(createAuditEntry(entry)).toEqual(entry);
  });

  it('accepts a create (no before), a delete (no after) and a system change (no actor)', () => {
    expect(() => createAuditEntry({ ...entry, before: null })).not.toThrow();
    expect(() => createAuditEntry({ ...entry, after: null })).not.toThrow();
    expect(() => createAuditEntry({ ...entry, actorId: null, ip: null })).not.toThrow();
  });

  it.each([
    ['action', { action: 'setPrices' }],
    ['action', { action: 'listing.' }],
    ['action', { action: 'Listing.update' }],
    ['entity', { entity: '' }],
    ['entity', { entity: 'listing prices' }],
    ['entityId', { entityId: '' }],
    ['entityId', { entityId: 'x'.repeat(129) }],
    ['change', { before: null, after: null }],
  ])('refuses a bad %s', (reason, change) => {
    expect(() => createAuditEntry({ ...entry, ...change })).toThrow(InvalidAuditEntryError);
    expect(() => createAuditEntry({ ...entry, ...change })).toThrow(`not valid: ${reason}`);
  });

  it('keeps only that a personal field was there, never its value', () => {
    const masked = createAuditEntry({
      ...entry,
      entity: 'lead',
      before: { status: 'new', phone: '+9647501234567', name: null },
      after: {
        status: 'contacted',
        phone: '+9647700000000',
        contacts: [{ email: 'a@example.com', ownerName: 'Owner' }],
        owner: { ownerPhone: '+9647511111111' },
      },
    });
    expect(masked.before).toEqual({ status: 'new', phone: PRIVATE_VALUE, name: null });
    expect(masked.after).toEqual({
      status: 'contacted',
      phone: PRIVATE_VALUE,
      contacts: [{ email: PRIVATE_VALUE, ownerName: PRIVATE_VALUE }],
      owner: { ownerPhone: PRIVATE_VALUE },
    });
  });
});
