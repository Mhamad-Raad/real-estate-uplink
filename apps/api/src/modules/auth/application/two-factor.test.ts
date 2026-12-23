import { describe, expect, it } from 'vitest';
import { fakeGateway } from '../../../../tests/support/fake-gateway.ts';
import { inMemoryAuth } from '../../../../tests/support/in-memory-auth-app.ts';
import { staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import { ForbiddenError, RateLimitedError } from '../../../shared/kernel/errors.ts';
import {
  TwoFactorAlreadyEnabledError,
  TwoFactorInvalidError,
  TwoFactorNotEnabledError,
  WrongPasswordError,
} from '../domain/auth-errors.ts';

const cookies = { header: 'uplink.session_token=abc' };
const context = {
  actor: { id: 'staff-1', role: 'agent' as const },
  ip: '10.0.0.1',
  requestId: 'r',
};
const member = staffAccount();
const withTwoFactor = staffAccount({ twoFactorEnabled: true });

const setup = () => {
  const fake = fakeGateway();
  const auth = inMemoryAuth(fake.gateway);
  auth.staff.add(member);
  return { ...fake, ...auth };
};

const nameOf = async (attempt: Promise<unknown>) => {
  const error: unknown = await attempt.catch((caught: unknown) => caught);
  return error instanceof Error ? error.name : 'none';
};

describe('turning two-factor on and off', () => {
  it('owners and admins cannot turn it off', async () => {
    const { useCases } = setup();
    const admin = staffAccount({ role: 'admin', twoFactorEnabled: true });
    await expect(useCases.disableTwoFactor(cookies, context, admin, 'pw')).rejects.toThrow(
      ForbiddenError,
    );
  });

  it('an agent may turn it off with the password, which ends their links', async () => {
    const { useCases, answers, staff, log } = setup();
    answers.passwordRight = true;
    await useCases.disableTwoFactor(cookies, context, withTwoFactor, 'pw');
    expect(staff.endedLinks).toEqual(['staff-1']);
    expect(log.entries.map((entry) => entry.action)).toEqual(['staff.disableTwoFactor']);
  });

  it('cannot start or confirm again once it is on', async () => {
    const { useCases } = setup();
    await expect(useCases.startTwoFactor(cookies, context, withTwoFactor, 'pw')).rejects.toThrow(
      TwoFactorAlreadyEnabledError,
    );
    await expect(
      useCases.confirmTwoFactor(cookies, context, withTwoFactor, '123456'),
    ).rejects.toThrow(TwoFactorAlreadyEnabledError);
  });

  it('records the start, and limits wrong setup codes per member', async () => {
    const { useCases, answers, log } = setup();
    answers.passwordRight = true;
    await useCases.startTwoFactor(cookies, context, member, 'pw');
    const names: string[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      names.push(await nameOf(useCases.confirmTwoFactor(cookies, context, member, '000000')));
    }
    expect(names.slice(0, 9).every((name) => name === TwoFactorInvalidError.name)).toBe(true);
    expect(names.slice(9)).toEqual([RateLimitedError.name, RateLimitedError.name]);
    const actions = log.entries.map((entry) => entry.action);
    expect(actions[0]).toBe('staff.startTwoFactor');
    expect(actions.filter((action) => action === 'staff.twoFactorSetupFailed')).toHaveLength(10);
  });
});

describe('the password asked again', () => {
  it('counts with the sign-in limit on the email: five wrong, then paused', async () => {
    const { useCases } = setup();
    const names: string[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      names.push(await nameOf(useCases.startTwoFactor(cookies, context, member, 'wrong')));
    }
    expect(names.slice(0, 4)).toEqual(Array(4).fill(WrongPasswordError.name));
    expect(names.slice(4)).toEqual([RateLimitedError.name, RateLimitedError.name]);
    await expect(
      useCases.signIn(
        { header: null },
        { email: member.email, password: 'x' },
        { ...context, userAgent: null },
      ),
    ).rejects.toThrow(RateLimitedError);
  });

  it('applies to the password change and turning two-factor off too', async () => {
    const { useCases, calls } = setup();
    const change = { currentPassword: 'wrong', newPassword: 'a new pass phrase' };
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await nameOf(useCases.changePassword(cookies, context, member, change));
      await nameOf(useCases.disableTwoFactor(cookies, context, withTwoFactor, 'wrong'));
    }
    expect(calls.length).toBe(5);
  });
});

describe('recovery', () => {
  it('new backup codes need a fresh code and the password', async () => {
    const { useCases, answers, log } = setup();
    answers.totpRight = true;
    answers.passwordRight = true;
    const input = { password: 'pw', code: '123456' };
    expect(await useCases.newBackupCodes(cookies, context, withTwoFactor, input)).toEqual([
      'AAAAA-11111',
    ]);
    await expect(useCases.newBackupCodes(cookies, context, withTwoFactor, input)).rejects.toThrow(
      TwoFactorInvalidError,
    );
    expect(log.entries.map((entry) => entry.action)).toContain('staff.newBackupCodes');
  });

  it('a new phone: the password first, then a code from the new app', async () => {
    const { useCases, answers, staff, log } = setup();
    answers.passwordRight = true;
    const started = await useCases.startReplaceTwoFactor(context, withTwoFactor, 'pw');
    expect(started.manualKey).toBe('NEW');
    await expect(
      useCases.confirmReplaceTwoFactor(context, withTwoFactor, '000000'),
    ).rejects.toThrow(TwoFactorInvalidError);
    answers.confirmRight = true;
    await useCases.confirmReplaceTwoFactor(context, withTwoFactor, '123456');
    expect(staff.endedLinks).toEqual(['staff-1']);
    expect(log.entries.map((entry) => entry.action)).toContain('staff.replaceTwoFactor');
  });

  it('needs two-factor to be on', async () => {
    const { useCases } = setup();
    await expect(useCases.startReplaceTwoFactor(context, member, 'pw')).rejects.toThrow(
      TwoFactorNotEnabledError,
    );
  });
});
