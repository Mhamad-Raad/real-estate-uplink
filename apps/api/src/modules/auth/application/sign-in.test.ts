import { describe, expect, it } from 'vitest';
import { fakeGateway, sessionInfo } from '../../../../tests/support/fake-gateway.ts';
import { inMemoryAuth, staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import { RateLimitedError } from '../../../shared/kernel/errors.ts';
import {
  InvalidCredentialsError,
  StaffDisabledError,
  TwoFactorChallengeExpiredError,
  TwoFactorInvalidError,
} from '../domain/auth-errors.ts';

const meta = { ip: '203.0.113.7', requestId: 'r-1', userAgent: 'test' };
const input = { email: ' Member@Example.com ', password: 'wrong password!' };

const setup = () => {
  const fake = fakeGateway();
  const auth = inMemoryAuth(fake.gateway);
  auth.staff.add(staffAccount());
  return { ...fake, ...auth };
};

describe('signIn', () => {
  it('signs in with the email normalised, and records it', async () => {
    const { useCases, answers, calls, log } = setup();
    answers.signIn = { kind: 'signedIn', session: sessionInfo(), cookies: ['c=1'] };
    const outcome = await useCases.signIn(input, meta);
    expect(outcome.kind).toBe('signedIn');
    expect(calls).toEqual(['signIn:member@example.com']);
    expect(log.entries.map((entry) => [entry.action, entry.entityId, entry.ip])).toEqual([
      ['staff.signIn', 'staff-1', '203.0.113.7'],
    ]);
  });

  it('counts wrong passwords down, then locks before checking the password', async () => {
    const { useCases, calls } = setup();
    const left: number[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const error: unknown = await useCases.signIn(input, meta).catch((caught: unknown) => caught);
      if (error instanceof InvalidCredentialsError) left.push(Number(error.details?.triesLeft));
    }
    expect(left).toEqual([4, 3, 2, 1]);
    await expect(useCases.signIn(input, meta)).rejects.toThrow(RateLimitedError);
    await expect(useCases.signIn(input, meta)).rejects.toThrow(RateLimitedError);
    expect(calls).toHaveLength(5);
  });

  it('treats an email with no account the same, and records it without the email', async () => {
    const { useCases, log } = setup();
    const error = await useCases
      .signIn({ email: 'nobody@example.com', password: 'x' }, meta)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(InvalidCredentialsError);
    expect(log.entries[0]).toMatchObject({ action: 'staff.signInFailed', entityId: 'unknown' });
    expect(JSON.stringify(log.entries)).not.toContain('nobody@example.com');
  });

  it('says a turned-off member is turned off, after the right password', async () => {
    const { useCases, answers } = setup();
    answers.signIn = { kind: 'disabled' };
    await expect(useCases.signIn(input, meta)).rejects.toThrow(StaffDisabledError);
  });

  it('asks for the code when two-factor is on', async () => {
    const { useCases, answers } = setup();
    answers.signIn = { kind: 'twoFactorRequired', cookies: ['two=1'] };
    expect(await useCases.signIn(input, meta)).toEqual({
      kind: 'twoFactorRequired',
      cookies: ['two=1'],
    });
  });
});

describe('verifyTwoFactor', () => {
  const cookies = { header: 'uplink.two_factor=abc' };
  const code = { method: 'totp' as const, code: '123456' };

  it('says how many tries are left, and ends the sign-in at five', async () => {
    const { useCases } = setup();
    const left: unknown[] = [];
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const error: unknown = await useCases
        .verifyTwoFactor(cookies, code, meta)
        .catch((caught: unknown) => caught);
      left.push(
        error instanceof TwoFactorInvalidError
          ? error.details?.triesLeft
          : error instanceof TwoFactorChallengeExpiredError && error.details?.reason,
      );
    }
    expect(left).toEqual([4, 3, 2, 1, 'tooManyTries']);
  });

  it('needs the challenge cookie', async () => {
    const { useCases, answers, calls } = setup();
    answers.challenge = null;
    await expect(useCases.verifyTwoFactor(cookies, code, meta)).rejects.toThrow(
      TwoFactorChallengeExpiredError,
    );
    expect(calls).toEqual([]);
  });

  it('signs in and records a backup code use', async () => {
    const { useCases, answers, log } = setup();
    answers.twoFactor = { kind: 'signedIn', session: sessionInfo(), cookies: [] };
    const { signedIn } = await useCases.verifyTwoFactor(
      cookies,
      { method: 'backup', code: 'ABCDE-12345' },
      meta,
    );
    expect(signedIn.staff.id).toBe('staff-1');
    expect(log.entries.map((entry) => entry.action)).toEqual(['staff.signInBackupCode']);
    expect(JSON.stringify(log.entries)).not.toContain('ABCDE-12345');
  });
});
