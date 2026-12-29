import { UplinkApiError } from '@uplink/api-client';
import { messages } from '@uplink/i18n/messages';
import i18next from 'i18next';
import { describe, expect, it, vi } from 'vitest';
import {
  type AuthProblem,
  describeProblem,
  endsTheStep,
  noticeProblem,
  pageAfterSignIn,
  problemOf,
} from './auth-problems';

const refused = (...args: ConstructorParameters<typeof UplinkApiError>) =>
  problemOf(new UplinkApiError(...args));

describe('auth problems', () => {
  it('reads the API errors of each step', () => {
    const details = { triesLeft: 2 };
    expect(refused('INVALID_CREDENTIALS', 'x', { details })).toEqual({
      kind: 'wrongDetails',
      triesLeft: 2,
    });
    expect(refused('INVALID_CREDENTIALS', 'x')).toEqual({ kind: 'wrongPassword' });
    expect(refused('RATE_LIMITED', 'x', { details: { retryAfterSeconds: 61 } })).toEqual({
      kind: 'paused',
      minutes: 2,
    });
    expect(refused('RATE_LIMITED', 'x', { retryAfterSeconds: 0 })).toEqual({
      kind: 'paused',
      minutes: 1,
    });
    expect(refused('SIGN_IN_LOCKED', 'x')).toEqual({ kind: 'lockedReset' });
    expect(refused('TWO_FACTOR_INVALID', 'x', { details })).toEqual({
      kind: 'wrongCode',
      triesLeft: 2,
    });
    expect(refused('TWO_FACTOR_INVALID', 'x')).toEqual({ kind: 'codeWrong' });
    const tooMany = { details: { reason: 'tooManyTries' } };
    expect(refused('TWO_FACTOR_CHALLENGE_EXPIRED', 'x', tooMany)).toEqual({ kind: 'tooManyCodes' });
    expect(refused('TWO_FACTOR_CHALLENGE_EXPIRED', 'x')).toEqual({ kind: 'expired' });
    expect(refused('UNAUTHENTICATED', 'x')).toEqual({ kind: 'expired' });
    expect(refused('RESET_TOKEN_INVALID', 'x')).toEqual({ kind: 'tokenInvalid' });
    expect(refused('NETWORK', 'x')).toEqual({ kind: 'failed' });
    expect(problemOf(new Error('down'))).toEqual({ kind: 'failed' });
  });

  it('ignores a count that is not one', () => {
    const details = { triesLeft: 'two' };
    expect(refused('TWO_FACTOR_INVALID', 'x', { details })).toEqual({ kind: 'codeWrong' });
  });

  it('reports only failures nobody expected', () => {
    const report = vi.fn();
    vi.stubGlobal('reportError', report);
    const down = new Error('down');
    noticeProblem(new UplinkApiError('SIGN_IN_LOCKED', 'x'));
    expect(report).not.toHaveBeenCalled();
    noticeProblem(down);
    expect(report).toHaveBeenCalledWith(down);
    vi.unstubAllGlobals();
  });

  it('ends the step only when it cannot go on', () => {
    const over: AuthProblem[] = [
      { kind: 'tooManyCodes' },
      { kind: 'expired' },
      { kind: 'lockedReset' },
    ];
    for (const problem of over) expect(endsTheStep(problem)).toBe(true);
    expect(endsTheStep({ kind: 'wrongCode', triesLeft: 2 })).toBe(false);
    expect(endsTheStep({ kind: 'failed' })).toBe(false);
  });

  it('has words for every problem in every language', async () => {
    const problems: AuthProblem[] = [
      { kind: 'wrongDetails', triesLeft: 1 },
      { kind: 'paused', minutes: 15 },
      { kind: 'lockedReset' },
      { kind: 'wrongCode', triesLeft: 3 },
      { kind: 'codeWrong' },
      { kind: 'tooManyCodes' },
      { kind: 'expired' },
      { kind: 'wrongPassword' },
      { kind: 'tokenInvalid' },
      { kind: 'failed' },
    ];
    for (const locale of ['ckb', 'ar', 'en'] as const) {
      const words = i18next.createInstance();
      await words.init({ lng: locale, resources: { [locale]: { translation: messages[locale] } } });
      const t = words.getFixedT(locale, 'translation', 'dashboardAuth.errors');
      for (const problem of problems) {
        const text = describeProblem(problem, t);
        expect(text, `${locale} ${problem.kind}`).not.toMatch(/dashboardAuth|{{/);
      }
    }
  });

  it('sends a member without two-factor to its setup first', () => {
    const staff = {
      id: '01a2a6d3-f21e-7648-93db-c8e13c41fd28',
      name: 'A',
      email: 'a@example.com',
      role: 'owner',
      locale: 'ckb',
      hasTotp: false,
    } as const;
    const expiresAt = '2026-12-24T10:00:00.000Z';
    expect(pageAfterSignIn({ staff, twoFactorSetupRequired: true, expiresAt })).toBe(
      '/login/two-factor',
    );
    expect(pageAfterSignIn({ staff, twoFactorSetupRequired: false, expiresAt })).toBe('/overview');
  });
});
