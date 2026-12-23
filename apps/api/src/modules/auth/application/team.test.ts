import { describe, expect, it } from 'vitest';
import { fakeGateway } from '../../../../tests/support/fake-gateway.ts';
import { inMemoryAuth } from '../../../../tests/support/in-memory-auth-app.ts';
import { staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import { ForbiddenError, VersionConflictError } from '../../../shared/kernel/errors.ts';
import type { StaffRole } from '../../../shared/kernel/permissions/index.ts';
import { StaffEmailTakenError } from '../domain/auth-errors.ts';
import { INVITE_LINK_SECONDS } from '../domain/session-policy.ts';

const contextOf = (role: StaffRole, id = `${role}-1`) => ({
  actor: { id, role },
  ip: '203.0.113.7',
  requestId: 'r-1',
});

const setup = () => {
  const fake = fakeGateway();
  const auth = inMemoryAuth(fake.gateway);
  auth.staff.add(staffAccount({ id: 'owner-1', role: 'owner', email: 'owner@example.com' }));
  return { ...fake, ...auth };
};

const invite = { name: 'New Agent', email: 'New@Example.com', role: 'agent' as const };

describe('inviteStaff', () => {
  it('lets only the owner add someone', async () => {
    const { useCases } = setup();
    await expect(useCases.inviteStaff(contextOf('admin'), invite)).rejects.toThrow(ForbiddenError);
  });

  it('adds the member, records it, and emails a link after the answer', async () => {
    const { useCases, log, mail, jobs, calls } = setup();
    const created = await useCases.inviteStaff(contextOf('owner'), invite);
    expect(created.email).toBe('new@example.com');
    expect(log.entries.map((entry) => entry.action)).toEqual(['staff.create']);
    expect(mail.sent).toEqual([]);
    await jobs.flush();
    expect(calls).toEqual([`token:${created.id}:${String(INVITE_LINK_SECONDS)}`]);
    expect(mail.sent[0]?.to).toBe('new@example.com');
    expect(mail.sent[0]?.text).toContain('#token=');
    expect(mail.sent[0]?.text).toContain('72');
  });

  it('refuses an email that is taken', async () => {
    const { useCases } = setup();
    await expect(
      useCases.inviteStaff(contextOf('owner'), { ...invite, email: 'owner@example.com' }),
    ).rejects.toThrow(StaffEmailTakenError);
  });
});

describe('updateStaff', () => {
  it('turns a member off, ends their sessions and records it', async () => {
    const { useCases, staff, log } = setup();
    staff.add(staffAccount({ id: 'agent-1' }));
    staff.sessions.set('a', {
      id: 's',
      staffId: 'agent-1',
      signedInAt: new Date(),
      expiresAt: new Date(),
    });
    const updated = await useCases.updateStaff(contextOf('owner'), 'agent-1', {
      version: 1,
      role: 'agent',
      isActive: false,
    });
    expect(updated.isActive).toBe(false);
    expect(staff.sessions.size).toBe(0);
    expect(log.entries[0]).toMatchObject({
      action: 'staff.disable',
      before: { isActive: true },
      after: { isActive: false },
    });
  });

  it('refuses an old version', async () => {
    const { useCases, staff } = setup();
    staff.add(staffAccount({ id: 'agent-1', version: 3 }));
    await expect(
      useCases.updateStaff(contextOf('owner'), 'agent-1', {
        version: 2,
        role: 'admin',
        isActive: true,
      }),
    ).rejects.toThrow(VersionConflictError);
  });
});

describe('bootstrapOwner', () => {
  it('refuses once an owner exists', async () => {
    const { bootstrapOwner } = setup();
    await expect(bootstrapOwner({ name: 'Two', email: 'two@example.com' })).rejects.toThrow(
      'ownerExists',
    );
  });

  it('makes the first owner and records it as a system change', async () => {
    const fake = fakeGateway();
    const auth = inMemoryAuth(fake.gateway);
    const owner = await auth.bootstrapOwner({ name: 'First', email: 'first@example.com' });
    expect(owner.role).toBe('owner');
    expect(auth.staff.locks).toBe(1);
    expect(auth.log.entries[0]).toMatchObject({ action: 'staff.create', actorId: null });
  });
});
