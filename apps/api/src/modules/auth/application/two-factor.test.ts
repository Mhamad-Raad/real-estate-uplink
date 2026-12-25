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
    const { useCases, answers, staff, log, jobs, mail } = setup();
    staff.add(staffAccount({ id: 'owner-1', role: 'owner', email: 'owner@example.com' }));
    answers.passwordRight = true;
    await useCases.disableTwoFactor(cookies, context, withTwoFactor, 'pw');
    expect(staff.endedLinks).toEqual(['staff-1']);
    expect(log.entries.map((entry) => entry.action)).toEqual(['staff.disableTwoFactor']);
    await jobs.flush();
    expect(mail.sent.map((sent) => [sent.to, sent.subject])).toEqual([
      ['member@example.com', 'چوونەژوورەوەی دوو هەنگاوی کوژایەوە'],
      ['owner@example.com', 'ئەندامێکی تیم چوونەژوورەوەی دوو هەنگاوی کوژاندەوە'],
    ]);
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
  it('counts per member: five wrong, then paused, without pausing sign-in', async () => {
    const { useCases } = setup();
    const names: string[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      names.push(await nameOf(useCases.startTwoFactor(cookies, context, member, 'wrong')));
    }
    expect(names.slice(0, 4)).toEqual(Array(4).fill(WrongPasswordError.name));
    expect(names.slice(4)).toEqual([RateLimitedError.name, RateLimitedError.name]);
    const signIn = { email: member.email, password: 'x' };
    const elsewhere = { ip: '198.51.100.9', requestId: 'r', userAgent: null };
    expect(await nameOf(useCases.signIn({ header: null }, signIn, elsewhere))).toBe(
      'InvalidCredentialsError',
    );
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
  const codes = { password: 'pw', code: '123456' };

  it('new backup codes need the password, then a fresh code from the app', async () => {
    const { useCases, answers, log, jobs, mail } = setup();
    answers.totpRight = true;
    answers.passwordRight = true;
    expect(await useCases.newBackupCodes(cookies, context, withTwoFactor, codes)).toEqual([
      'AAAAA-11111',
    ]);
    await expect(useCases.newBackupCodes(cookies, context, withTwoFactor, codes)).rejects.toThrow(
      TwoFactorInvalidError,
    );
    expect(log.entries.map((entry) => entry.action)).toContain('staff.newBackupCodes');
    await jobs.flush();
    expect(mail.sent.map((sent) => sent.subject)).toEqual(['کۆدی یەدەگی نوێ بۆ Uplink']);
  });

  it('a wrong password for new backup codes never reaches the code check', async () => {
    const { useCases, answers, calls } = setup();
    answers.totpRight = true;
    await expect(useCases.newBackupCodes(cookies, context, withTwoFactor, codes)).rejects.toThrow(
      WrongPasswordError,
    );
    expect(calls).not.toContain('newBackupCodes');
  });

  it('counts wrong codes for new backup codes on the growing setup limit', async () => {
    const { useCases, answers, attempts } = setup();
    answers.passwordRight = true;
    for (let tried = 0; tried < 10; tried += 1) {
      await nameOf(useCases.newBackupCodes(cookies, context, withTwoFactor, codes));
    }
    expect([...attempts.pauses.keys()]).toEqual(['twoFactor.wrongSetupCode.staff:staff-1']);
    expect([...attempts.pauses.values()][0]?.untilReset).toBe(false);
  });

  it('a new phone: the password and a current code, then a code from the new app', async () => {
    const { useCases, answers, staff, log, jobs, mail } = setup();
    answers.passwordRight = true;
    answers.totpRight = true;
    const input = { ...codes, method: 'totp' as const };
    const started = await useCases.startReplaceTwoFactor(cookies, context, withTwoFactor, input);
    expect(started.manualKey).toBe('NEW');
    await expect(
      useCases.confirmReplaceTwoFactor(context, withTwoFactor, {
        code: '000000',
        currentSessionId: 'session-1',
      }),
    ).rejects.toThrow(TwoFactorInvalidError);
    answers.confirmRight = true;
    await useCases.confirmReplaceTwoFactor(context, withTwoFactor, {
      code: '654321',
      currentSessionId: 'session-1',
    });
    expect(staff.endedLinks).toEqual(['staff-1']);
    expect(log.entries.map((entry) => entry.action)).toContain('staff.replaceTwoFactor');
    await jobs.flush();
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]?.subject).toBe('کۆدەکانی چوونەژوورەوەت گوازرانەوە بۆ مۆبایلێکی نوێ');
  });

  it('a new phone with the password alone is refused', async () => {
    const { useCases, answers } = setup();
    answers.passwordRight = true;
    const input = { ...codes, method: 'totp' as const };
    await expect(
      useCases.startReplaceTwoFactor(cookies, context, withTwoFactor, input),
    ).rejects.toThrow(TwoFactorInvalidError);
  });

  it('a new phone with a backup code spends it, since the old phone may be gone', async () => {
    const { useCases, answers, calls } = setup();
    answers.passwordRight = true;
    answers.backupRight = true;
    const input = { password: 'pw', method: 'backup' as const, code: 'BBBBB-22222' };
    await useCases.startReplaceTwoFactor(cookies, context, withTwoFactor, input);
    expect(calls).toContain('spendBackupCode:BBBBB-22222');
  });

  it('needs two-factor to be on', async () => {
    const { useCases } = setup();
    const input = { ...codes, method: 'totp' as const };
    await expect(useCases.startReplaceTwoFactor(cookies, context, member, input)).rejects.toThrow(
      TwoFactorNotEnabledError,
    );
  });
});
