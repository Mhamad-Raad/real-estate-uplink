import { describe, expect, it } from 'vitest';
import {
  createSampleStaffAuth,
  SAMPLE_STAFF_AUTH,
  SAMPLE_STAFF_AUTH_RULES,
} from '../src/sample/index.ts';
import { expectFailure } from '../src/testing/index.ts';

const clock = () => {
  let at = Date.parse('2026-12-23T09:00:00.000Z');
  return {
    now: () => new Date(at),
    advanceSeconds: (seconds: number) => {
      at += seconds * 1000;
    },
  };
};

const right = { email: SAMPLE_STAFF_AUTH.email, password: SAMPLE_STAFF_AUTH.password };
const wrong = { ...right, password: 'not-the-password' };
const code = (value: string) => ({ method: 'totp' as const, code: value });

describe('sample staff sign-in', () => {
  it('counts wrong passwords down to a pause that ends after a while', async () => {
    const time = clock();
    const auth = createSampleStaffAuth({ now: time.now });
    for (let left = SAMPLE_STAFF_AUTH_RULES.passwordTries - 1; left > 0; left -= 1) {
      const error = await expectFailure(auth.signIn(wrong), 'INVALID_CREDENTIALS');
      expect(error.details).toEqual({ triesLeft: left });
    }
    const paused = await expectFailure(auth.signIn(wrong), 'RATE_LIMITED');
    expect(paused.retryAfterSeconds).toBe(SAMPLE_STAFF_AUTH_RULES.pauseSeconds);
    // Even the right password waits for the pause.
    await expectFailure(auth.signIn(right), 'RATE_LIMITED');
    time.advanceSeconds(SAMPLE_STAFF_AUTH_RULES.pauseSeconds);
    expect(await auth.signIn(right)).toEqual({ status: 'twoFactorRequired' });
  });

  it('ends the code step after too many wrong codes or when time is up', async () => {
    const time = clock();
    const auth = createSampleStaffAuth({ now: time.now });
    await auth.signIn(right);
    for (let left = SAMPLE_STAFF_AUTH_RULES.codeTries - 1; left > 0; left -= 1) {
      const error = await expectFailure(auth.verifyTwoFactor(code('000000')), 'TWO_FACTOR_INVALID');
      expect(error.details).toEqual({ triesLeft: left });
    }
    const over = await expectFailure(
      auth.verifyTwoFactor(code('000000')),
      'TWO_FACTOR_CHALLENGE_EXPIRED',
    );
    expect(over.details).toEqual({ reason: 'tooManyTries' });
    await auth.signIn(right);
    time.advanceSeconds(SAMPLE_STAFF_AUTH_RULES.codeSeconds);
    const late = await expectFailure(
      auth.verifyTwoFactor(code(SAMPLE_STAFF_AUTH.code)),
      'TWO_FACTOR_CHALLENGE_EXPIRED',
    );
    expect(late.details).toEqual({ reason: 'expired' });
  });

  it('takes a backup code once', async () => {
    const auth = createSampleStaffAuth();
    const backup = { method: 'backup' as const, code: SAMPLE_STAFF_AUTH.backupCode };
    await auth.signIn(right);
    expect((await auth.verifyTwoFactor(backup)).session.staff.email).toBe(right.email);
    await auth.signIn(right);
    await expectFailure(auth.verifyTwoFactor(backup), 'TWO_FACTOR_INVALID');
  });

  it('signs an owner without two-factor straight in, to the setup', async () => {
    const auth = createSampleStaffAuth();
    const first = await auth.signIn({ ...right, email: SAMPLE_STAFF_AUTH.setupEmail });
    if (first.status !== 'signedIn') throw new Error('Expected a session');
    expect(first.session.twoFactorSetupRequired).toBe(true);
    await expectFailure(auth.startTwoFactor('wrong-password'), 'INVALID_CREDENTIALS');
    const setup = await auth.startTwoFactor(SAMPLE_STAFF_AUTH.password);
    expect(setup.backupCodes).toHaveLength(10);
    await expectFailure(auth.confirmTwoFactor({ code: '000000' }), 'TWO_FACTOR_INVALID');
    const { session } = await auth.confirmTwoFactor({ code: SAMPLE_STAFF_AUTH.code });
    expect([session.twoFactorSetupRequired, session.staff.hasTotp]).toEqual([false, true]);
  });

  it('sets a new password once with the sample link, which lifts the pause', async () => {
    const auth = createSampleStaffAuth();
    for (let tries = 0; tries < SAMPLE_STAFF_AUTH_RULES.passwordTries; tries += 1) {
      await auth.signIn(wrong).catch(() => undefined);
    }
    const reset = { token: SAMPLE_STAFF_AUTH.resetToken, newPassword: 'a-brand-new-password' };
    await auth.resetPassword(reset);
    await expectFailure(auth.resetPassword(reset), 'RESET_TOKEN_INVALID');
    expect(await auth.signIn({ ...right, password: reset.newPassword })).toEqual({
      status: 'twoFactorRequired',
    });
  });
});
