import { describe, expect, it } from 'vitest';
import { createSampleSignIn, SAMPLE_SIGN_IN, SAMPLE_SIGN_IN_RULES } from './sample-auth';

const clock = () => {
  let at = Date.parse('2026-12-23T09:00:00.000Z');
  return {
    now: () => new Date(at),
    advanceMinutes: (minutes: number) => {
      at += minutes * 60_000;
    },
  };
};

const wrong = { email: SAMPLE_SIGN_IN.email, password: 'nope' };
const right = {
  email: ` ${SAMPLE_SIGN_IN.email.toUpperCase()} `,
  password: SAMPLE_SIGN_IN.password,
};

describe('sample sign-in', () => {
  it('asks for the code after the right details, then signs in', async () => {
    const signIn = createSampleSignIn();
    const step = await signIn.signInWithPassword(right);
    expect(step.kind).toBe('code_needed');
    if (step.kind !== 'code_needed') return;
    const done = await signIn.verifyCode({ challengeId: step.challengeId, code: '123456' });
    expect(done).toEqual({ kind: 'signed_in' });
    // A used challenge cannot sign in twice.
    expect(await signIn.verifyCode({ challengeId: step.challengeId, code: '123456' })).toEqual({
      kind: 'expired',
    });
  });

  it('counts wrong details down to a lock that ends after a while', async () => {
    const time = clock();
    const signIn = createSampleSignIn({ now: time.now });
    for (let left = SAMPLE_SIGN_IN_RULES.passwordTries - 1; left > 0; left -= 1) {
      expect(await signIn.signInWithPassword(wrong)).toEqual({
        kind: 'wrong_details',
        triesLeft: left,
      });
    }
    const locked = await signIn.signInWithPassword(wrong);
    expect(locked.kind).toBe('locked');
    // Even the right details wait for the lock.
    expect((await signIn.signInWithPassword(right)).kind).toBe('locked');
    time.advanceMinutes(SAMPLE_SIGN_IN_RULES.lockMinutes);
    expect((await signIn.signInWithPassword(right)).kind).toBe('code_needed');
  });

  it('ends the code step after too many wrong codes or when time is up', async () => {
    const time = clock();
    const signIn = createSampleSignIn({ now: time.now });
    const first = await signIn.signInWithPassword(right);
    if (first.kind !== 'code_needed') throw new Error('Expected the code step.');
    for (let left = SAMPLE_SIGN_IN_RULES.codeTries - 1; left > 0; left -= 1) {
      expect(await signIn.verifyCode({ challengeId: first.challengeId, code: '000000' })).toEqual({
        kind: 'wrong_code',
        triesLeft: left,
      });
    }
    expect(await signIn.verifyCode({ challengeId: first.challengeId, code: '000000' })).toEqual({
      kind: 'too_many_tries',
    });
    const second = await signIn.signInWithPassword(right);
    if (second.kind !== 'code_needed') throw new Error('Expected the code step.');
    time.advanceMinutes(SAMPLE_SIGN_IN_RULES.codeMinutes);
    expect(await signIn.verifyCode({ challengeId: second.challengeId, code: '123456' })).toEqual({
      kind: 'expired',
    });
  });
});
