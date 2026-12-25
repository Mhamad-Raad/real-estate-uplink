import { describe, expect, it } from 'vitest';
import { fakeGateway, sessionInfo } from '../../../../tests/support/fake-gateway.ts';
import { inMemoryAuth } from '../../../../tests/support/in-memory-auth-app.ts';
import { staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import { RateLimitedError, ServerBusyError } from '../../../shared/kernel/errors.ts';
import { InvalidCredentialsError, SignInLockedError } from '../domain/auth-errors.ts';

const meta = { ip: '203.0.113.7', requestId: 'r-1', userAgent: 'test' };
const cookies = { header: null };
const input = { email: ' Member@Example.com ', password: 'wrong password!' };

const setup = () => {
  const fake = fakeGateway();
  const auth = inMemoryAuth(fake.gateway);
  auth.staff.add(staffAccount());
  return { ...fake, ...auth };
};

type Auth = ReturnType<typeof setup>;

/** Five wrong passwords per round, waiting out each pause; the pause each round got. */
const pauseRounds = async (
  useCases: Auth['useCases'],
  clock: Auth['clock'],
  from: { readonly header: string | null },
) => {
  const pauses: number[] = [];
  for (let round = 0; round < 3; round += 1) {
    let error: unknown = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      error = await codeOf(useCases.signIn(from, input, meta));
    }
    if (error instanceof RateLimitedError) pauses.push(error.retryAfterSeconds);
    clock.advance(pauses.at(-1) ?? 0);
  }
  return pauses;
};

const codeOf = async (attempt: Promise<unknown>) => {
  const error: unknown = await attempt.catch((caught: unknown) => caught);
  return error instanceof InvalidCredentialsError ? error.details?.triesLeft : error;
};

describe('signIn', () => {
  it('signs in with the email normalised, and records it with the member acting', async () => {
    const { useCases, answers, calls, log } = setup();
    answers.signIn = { kind: 'signedIn', session: sessionInfo(), cookies: ['c=1'] };
    const outcome = await useCases.signIn(cookies, input, meta);
    expect(outcome.kind).toBe('signedIn');
    expect(calls).toEqual(['signIn:member@example.com']);
    expect(log.entries.map((entry) => [entry.action, entry.actorId, entry.ip])).toEqual([
      ['staff.signIn', 'staff-1', '203.0.113.7'],
    ]);
  });

  it('counts wrong passwords down, then pauses before checking the password', async () => {
    const { useCases, calls } = setup();
    const answers: unknown[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      answers.push(await codeOf(useCases.signIn(cookies, input, meta)));
    }
    expect(answers.slice(0, 4)).toEqual([4, 3, 2, 1]);
    expect(answers[4]).toBeInstanceOf(RateLimitedError);
    expect(answers[5]).toBeInstanceOf(RateLimitedError);
    expect(calls).toHaveLength(5);
  });

  it('lets at most five of twenty parallel wrong passwords reach the check', async () => {
    const { useCases, calls } = setup();
    const tries = Array.from({ length: 20 }, (_, index) =>
      codeOf(useCases.signIn(cookies, input, { ...meta, ip: `10.0.0.${String(index)}` })),
    );
    const answers = await Promise.all(tries);
    expect(calls.length).toBeLessThanOrEqual(5);
    expect(
      answers.filter((answer) => answer instanceof RateLimitedError).length,
    ).toBeGreaterThanOrEqual(15);
  });

  it('gives the try back when the password could not be checked at all', async () => {
    const { useCases, answers } = setup();
    const busy = new ServerBusyError(5);
    answers.signInError = busy;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await expect(useCases.signIn(cookies, input, meta)).rejects.toBe(busy);
    }
  });

  it('gives a right password its try back', async () => {
    const { useCases, answers } = setup();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await codeOf(useCases.signIn(cookies, input, meta));
    }
    answers.signIn = { kind: 'signedIn', session: sessionInfo(), cookies: [] };
    await useCases.signIn(cookies, input, meta);
    answers.signIn = { kind: 'invalid' };
    expect(await codeOf(useCases.signIn(cookies, input, meta))).toBe(1);
  });

  it('pauses an email for a fixed 15 minutes, and emails about it once a day', async () => {
    const { useCases, clock, staff, jobs, mail, log } = setup();
    staff.add(staffAccount({ id: 'owner-1', role: 'owner', email: 'owner@example.com' }));
    const pauses = await pauseRounds(useCases, clock, cookies);
    expect(pauses).toEqual([900, 900, 900]);
    await jobs.flush();
    expect(mail.sent.map((message) => message.to).sort()).toEqual([
      'member@example.com',
      'owner@example.com',
    ]);
    expect(log.entries.filter((entry) => entry.action === 'staff.signInPaused')).toHaveLength(3);
  });

  it('treats an email with no account the same, and records it without the email', async () => {
    const { useCases, log } = setup();
    const answer = await codeOf(
      useCases.signIn(cookies, { email: 'nobody@example.com', password: 'x' }, meta),
    );
    expect(answer).toBe(4);
    expect(log.entries[0]).toMatchObject({ action: 'staff.signInFailed', entityId: 'unknown' });
    expect(JSON.stringify(log.entries)).not.toContain('nobody@example.com');
  });

  it('answers a turned-off member like a wrong password, and records why', async () => {
    const { useCases, answers, log } = setup();
    answers.signIn = { kind: 'disabled' };
    expect(await codeOf(useCases.signIn(cookies, input, meta))).toBe(4);
    expect(log.entries.map((entry) => [entry.action, entry.after])).toEqual([
      ['staff.signInRefused', { outcome: 'disabled' }],
    ]);
  });

  it('ends the session the browser already had', async () => {
    const { useCases, answers, staff } = setup();
    const previous = sessionInfo({ id: 'old-session' });
    staff.sessions.set('old', previous);
    answers.session = previous;
    answers.signIn = { kind: 'twoFactorRequired', cookies: ['two=1'] };
    expect(await useCases.signIn(cookies, input, meta)).toEqual({
      kind: 'twoFactorRequired',
      cookies: ['two=1'],
    });
    expect(staff.sessions.size).toBe(0);
  });

  it('is locked, not paused, when the pause says only a reset helps', async () => {
    const { useCases, attempts, clock } = setup();
    attempts.pauses.set('signIn.wrongPassword.account:member@example.com', {
      locks: 3,
      firstLockedAt: clock.now(),
      lockedUntil: clock.now(),
      untilReset: true,
    });
    await expect(useCases.signIn(cookies, input, meta)).rejects.toThrow(SignInLockedError);
  });
});
