import { describe, expect, it } from 'vitest';
import { isKnownDeviceOf } from './known-device.ts';
import { staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import { StaffChangeNotAllowedError } from './auth-errors.ts';
import { isPastMaxAge, SESSION_MAX_SECONDS } from './session-policy.ts';
import { normalizeEmail } from './staff-account.ts';
import { ensureStaffChangeAllowed } from './staff-changes.ts';
import { mustUseTwoFactor, needsTwoFactorSetup } from './two-factor-policy.ts';

describe('two-factor policy', () => {
  it.each([
    ['owner', true],
    ['admin', true],
    ['agent', false],
    ['photographer', false],
    ['viewer', false],
  ] as const)('%s must use it: %s', (role, must) => {
    expect(mustUseTwoFactor(role)).toBe(must);
    expect(needsTwoFactorSetup({ role, twoFactorEnabled: false })).toBe(must);
    expect(needsTwoFactorSetup({ role, twoFactorEnabled: true })).toBe(false);
  });
});

describe('session policy', () => {
  const signedInAt = new Date('2026-12-01T00:00:00Z');
  it('ends a session 30 days after sign-in', () => {
    const justBefore = new Date(signedInAt.getTime() + SESSION_MAX_SECONDS * 1000 - 1);
    expect(isPastMaxAge(signedInAt, justBefore)).toBe(false);
    expect(isPastMaxAge(signedInAt, new Date(justBefore.getTime() + 1))).toBe(true);
  });
});

describe('normalizeEmail', () => {
  it('ignores case and spaces around', () => {
    expect(normalizeEmail('  Owner@Example.COM ')).toBe('owner@example.com');
  });
});

describe('staff changes', () => {
  const owner = staffAccount({ id: 'owner-1', role: 'owner' });
  const agent = staffAccount({ id: 'agent-1', role: 'agent' });

  it('lets the owner change someone else', () => {
    expect(() => {
      ensureStaffChangeAllowed({
        actorId: owner.id,
        target: agent,
        change: { role: 'admin', isActive: true },
        activeOwners: 1,
      });
    }).not.toThrow();
  });

  it('refuses a change to yourself, but not a save that changes nothing', () => {
    const self = { actorId: owner.id, target: owner, activeOwners: 2 };
    expect(() => {
      ensureStaffChangeAllowed({ ...self, change: { role: 'owner', isActive: false } });
    }).toThrow(StaffChangeNotAllowedError);
    expect(() => {
      ensureStaffChangeAllowed({ ...self, change: { role: 'owner', isActive: true } });
    }).not.toThrow();
  });

  it('keeps the last active owner an active owner', () => {
    const other = staffAccount({ id: 'owner-2', role: 'owner' });
    const input = { actorId: owner.id, target: other };
    expect(() => {
      ensureStaffChangeAllowed({
        ...input,
        change: { role: 'admin', isActive: true },
        activeOwners: 1,
      });
    }).toThrow('lastOwner');
    expect(() => {
      ensureStaffChangeAllowed({
        ...input,
        change: { role: 'admin', isActive: true },
        activeOwners: 2,
      });
    }).not.toThrow();
  });

  it('never counts a sample owner as the last one', () => {
    const sample = staffAccount({ id: 'sample-1', role: 'owner', isSample: true });
    expect(() => {
      ensureStaffChangeAllowed({
        actorId: owner.id,
        target: sample,
        change: { role: 'owner', isActive: false },
        activeOwners: 1,
      });
    }).not.toThrow();
  });
});

describe('known devices', () => {
  const member = staffAccount({ id: 'staff-1', deviceEpoch: 2 });
  const device = { staffId: 'staff-1', deviceId: 'd', epoch: 2 };

  it('counts only for its member, at their current epoch, while they are active', () => {
    expect(isKnownDeviceOf(device, member)).toBe(true);
    expect(isKnownDeviceOf(null, member)).toBe(false);
    expect(isKnownDeviceOf(device, null)).toBe(false);
    expect(isKnownDeviceOf({ ...device, staffId: 'staff-2' }, member)).toBe(false);
    expect(isKnownDeviceOf({ ...device, epoch: 1 }, member)).toBe(false);
    expect(isKnownDeviceOf(device, { ...member, isActive: false })).toBe(false);
  });
});
