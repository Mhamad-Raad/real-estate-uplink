import { describe, expect, it } from 'vitest';
import { fakeGateway } from '../../../../tests/support/fake-gateway.ts';
import { inMemoryAuth } from '../../../../tests/support/in-memory-auth-app.ts';
import { staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import {
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  VersionConflictError,
} from '../../../shared/kernel/errors.ts';
import type { StaffRole } from '../../../shared/kernel/permissions/index.ts';
import { StaffChangeNotAllowedError, StaffEmailTakenError } from '../domain/auth-errors.ts';
import { INVITE_LINK_SECONDS, RESET_LINK_SECONDS } from '../domain/session-policy.ts';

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

describe('sendPasswordLink', () => {
  const agent = staffAccount({ id: 'agent-1', email: 'agent@example.com' });

  it('lets only the owner send one', async () => {
    const { useCases, staff } = setup();
    staff.add(agent);
    await expect(useCases.sendPasswordLink(contextOf('admin'), agent.id)).rejects.toThrow(
      ForbiddenError,
    );
  });

  it('emails the member a reset link at once, outside their reset cap, and records it', async () => {
    const { useCases, staff, mail, log, calls } = setup();
    staff.add(agent);
    await useCases.sendPasswordLink(contextOf('owner'), agent.id);
    expect(calls).toEqual([`token:agent-1:${String(RESET_LINK_SECONDS)}`]);
    expect(mail.sent.map((sent) => sent.to)).toEqual(['agent@example.com']);
    expect(log.entries.map((entry) => [entry.action, entry.actorId, entry.entityId])).toEqual([
      ['staff.sendPasswordLink', 'owner-1', 'agent-1'],
    ]);
  });

  it('refuses a turned-off member, a sample row and someone unknown', async () => {
    const { useCases, staff } = setup();
    staff.add({ ...agent, isActive: false });
    staff.add(staffAccount({ id: 'sample-1', email: 's@example.com', isSample: true }));
    for (const id of ['agent-1', 'sample-1']) {
      await expect(useCases.sendPasswordLink(contextOf('owner'), id)).rejects.toThrow(
        StaffChangeNotAllowedError,
      );
    }
    await expect(useCases.sendPasswordLink(contextOf('owner'), 'nobody')).rejects.toThrow(
      NotFoundError,
    );
  });

  it('refuses the owner themselves, like every change to oneself', async () => {
    const { useCases } = setup();
    await expect(useCases.sendPasswordLink(contextOf('owner'), 'owner-1')).rejects.toMatchObject({
      code: 'STAFF_CHANGE_NOT_ALLOWED',
      details: { reason: 'self' },
    });
  });

  it('records a try whose email failed, and passes the failure on', async () => {
    const { useCases, staff, mail, log } = setup();
    staff.add(agent);
    Object.assign(mail.mailer, { send: () => Promise.reject(new Error('smtp down')) });
    await expect(useCases.sendPasswordLink(contextOf('owner'), agent.id)).rejects.toThrow(
      'smtp down',
    );
    expect(log.entries.map((entry) => [entry.action, entry.after])).toEqual([
      ['staff.sendPasswordLink', { outcome: 'failed' }],
    ]);
  });

  it('counts per owner', async () => {
    const { useCases, staff } = setup();
    staff.add(agent);
    for (let sent = 0; sent < 10; sent += 1) {
      await useCases.sendPasswordLink(contextOf('owner'), agent.id);
    }
    await expect(useCases.sendPasswordLink(contextOf('owner'), agent.id)).rejects.toThrow(
      RateLimitedError,
    );
  });
});
