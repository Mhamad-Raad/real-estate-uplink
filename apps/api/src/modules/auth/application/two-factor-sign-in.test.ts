import { describe, expect, it } from 'vitest';
import { challengeFor, fakeGateway, sessionInfo } from '../../../../tests/support/fake-gateway.ts';
import { inMemoryAuth } from '../../../../tests/support/in-memory-auth-app.ts';
import { staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import {
  SignInLockedError,
  TwoFactorChallengeExpiredError,
  TwoFactorInvalidError,
} from '../domain/auth-errors.ts';

const meta = { ip: '203.0.113.7', requestId: 'r-1', userAgent: 'test' };
const cookies = { header: 'uplink.two_factor=abc' };
const code = { method: 'totp' as const, code: '123456' };

const setup = () => {
  const fake = fakeGateway();
  const auth = inMemoryAuth(fake.gateway);
  auth.staff.add(staffAccount());
  return { ...fake, ...auth };
};

const answerOf = async (attempt: Promise<unknown>) => {
  const error: unknown = await attempt.catch((caught: unknown) => caught);
  if (error instanceof TwoFactorInvalidError) return error.details?.triesLeft ?? 'invalid';
  if (error instanceof TwoFactorChallengeExpiredError) return error.reason;
  return error;
};

describe('verifyTwoFactor', () => {
  it('says how many tries are left, ends the sign-in at five, and records each', async () => {
    const { useCases, log, calls } = setup();
    const answers: unknown[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      answers.push(await answerOf(useCases.verifyTwoFactor(cookies, code, meta)));
    }
    expect(answers).toEqual([4, 3, 2, 1, 'tooManyTries', 'tooManyTries']);
    // The library's own row for the sign-in goes too, so its cookie can never be used again.
    expect(calls.filter((call) => call.startsWith('endChallenge:'))).toEqual([
      'endChallenge:challenge-1',
      'endChallenge:challenge-1',
    ]);
    const actions = log.entries.map((entry) => entry.action);
    expect(actions.filter((action) => action === 'staff.twoFactorFailed')).toHaveLength(5);
    expect(actions).toContain('staff.twoFactorChallengeEnded');
  });

  it('locks the member until a reset after three pauses in a day', async () => {
    const { useCases, answers, clock } = setup();
    let last: unknown = null;
    for (let round = 0; round < 3; round += 1) {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        // A new sign-in every five codes, as someone who knows the password would do.
        answers.challenge = {
          ...challengeFor(),
          key: `c-${String(round)}-${String(Math.floor(attempt / 5))}`,
        };
        last = await answerOf(
          useCases.verifyTwoFactor(cookies, code, {
            ...meta,
            ip: `10.0.${String(round)}.${String(attempt)}`,
          }),
        );
      }
      clock.advance(4 * 60 * 60);
    }
    expect(last).toBeInstanceOf(SignInLockedError);
    await expect(useCases.verifyTwoFactor(cookies, code, meta)).rejects.toThrow(SignInLockedError);
  });

  it('needs the challenge cookie', async () => {
    const { useCases, answers, calls } = setup();
    answers.challenge = null;
    expect(await answerOf(useCases.verifyTwoFactor(cookies, code, meta))).toBe('expired');
    expect(calls).toEqual([]);
  });

  it('refuses a code that was already used, ends the session it made, and starts over', async () => {
    const { useCases, answers, staff, log } = setup();
    answers.twoFactor = { kind: 'signedIn', session: sessionInfo(), cookies: [] };
    await useCases.verifyTwoFactor(cookies, code, meta);
    const second = sessionInfo({ id: 'session-2' });
    staff.sessions.set('second', second);
    answers.twoFactor = { kind: 'signedIn', session: second, cookies: [] };
    expect(await answerOf(useCases.verifyTwoFactor(cookies, code, meta))).toBe('expired');
    expect(staff.sessions.has('second')).toBe(false);
    expect(log.entries.map((entry) => entry.action)).toContain('staff.twoFactorCodeReused');
  });

  it('accepts the same code again once it has expired', async () => {
    const { useCases, answers, clock } = setup();
    answers.twoFactor = { kind: 'signedIn', session: sessionInfo(), cookies: [] };
    await useCases.verifyTwoFactor(cookies, code, meta);
    clock.advance(91);
    await expect(useCases.verifyTwoFactor(cookies, code, meta)).resolves.toBeDefined();
  });

  it('says "wrong" without a count when a parallel request took the sign-in', async () => {
    const { useCases, answers } = setup();
    answers.twoFactor = { kind: 'taken' };
    expect(await answerOf(useCases.verifyTwoFactor(cookies, code, meta))).toBe('invalid');
  });

  it('signs in and records a backup code use, without the code', async () => {
    const { useCases, answers, log } = setup();
    answers.twoFactor = { kind: 'signedIn', session: sessionInfo(), cookies: [] };
    const { signedIn } = await useCases.verifyTwoFactor(
      cookies,
      { method: 'backup', code: 'ABCDE-12345' },
      meta,
    );
    expect(signedIn.staff.id).toBe('staff-1');
    expect(log.entries.map((entry) => [entry.action, entry.actorId])).toEqual([
      ['staff.signInBackupCode', 'staff-1'],
    ]);
    expect(JSON.stringify(log.entries)).not.toContain('ABCDE-12345');
  });
});
