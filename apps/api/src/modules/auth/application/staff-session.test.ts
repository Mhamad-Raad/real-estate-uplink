import { describe, expect, it } from 'vitest';
import { fakeGateway, sessionInfo } from '../../../../tests/support/fake-gateway.ts';
import { inMemoryAuth } from '../../../../tests/support/in-memory-auth-app.ts';
import { staffAccount } from '../../../../tests/support/in-memory-auth.ts';

const cookies = { header: 'uplink.session_token=abc' };

const setup = (staff = staffAccount()) => {
  const fake = fakeGateway();
  const auth = inMemoryAuth(fake.gateway);
  auth.staff.add(staff);
  const session = sessionInfo({ signedInAt: auth.clock.now() });
  auth.staff.sessions.set('token', session);
  fake.answers.session = session;
  return { ...fake, ...auth };
};

describe('resolveSession', () => {
  it('gives the member and whether they must set up two-factor', async () => {
    const { useCases } = setup(staffAccount({ role: 'admin' }));
    const resolved = await useCases.resolveSession(cookies);
    expect(resolved?.staff.id).toBe('staff-1');
    expect(resolved?.twoFactorSetupRequired).toBe(true);
  });

  it('ends the session of a member who was turned off', async () => {
    const { useCases, staff } = setup(staffAccount({ isActive: false }));
    expect(await useCases.resolveSession(cookies)).toBeNull();
    expect(staff.sessions.size).toBe(0);
  });

  it('ends a session 30 days after sign-in', async () => {
    const { useCases, staff, clock } = setup();
    clock.advance(30 * 24 * 60 * 60);
    expect(await useCases.resolveSession(cookies)).toBeNull();
    expect(staff.sessions.size).toBe(0);
  });

  it('is null without a session', async () => {
    const { useCases, answers } = setup();
    answers.session = null;
    expect(await useCases.resolveSession(cookies)).toBeNull();
  });
});

describe('signOut', () => {
  it('clears the cookies even with nobody signed in', async () => {
    const { useCases, log } = setup();
    expect(await useCases.signOut(cookies, null)).toEqual(['uplink.session_token=; Max-Age=0']);
    expect(log.entries).toEqual([]);
  });
});
