import { isUplinkApiError } from '@uplink/api-client';
import type { StaffSession } from '@uplink/contracts';
import type { TFunction } from 'i18next';

/** What went wrong in a sign-in or account step, as the screen tells it. */
export type AuthProblem =
  | { readonly kind: 'wrongDetails'; readonly triesLeft: number }
  | { readonly kind: 'paused'; readonly minutes: number }
  /** Paused too often: only a password reset opens sign-in again. */
  | { readonly kind: 'lockedReset' }
  | { readonly kind: 'wrongCode'; readonly triesLeft: number }
  /** A wrong or already used code, with no count of tries (the setup step, a reused code). */
  | { readonly kind: 'codeWrong' }
  | { readonly kind: 'tooManyCodes' }
  | { readonly kind: 'expired' }
  | { readonly kind: 'wrongPassword' }
  | { readonly kind: 'tokenInvalid' }
  /** The call did not get an answer it could use (network, server). */
  | { readonly kind: 'failed' };

const countIn = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;

/** Whole minutes, at least 1, so a message never says "0 minutes". */
const minutesOf = (seconds: number | undefined) => Math.max(1, Math.ceil((seconds ?? 60) / 60));

export const problemOf = (error: unknown): AuthProblem => {
  if (!isUplinkApiError(error)) return { kind: 'failed' };
  const triesLeft = countIn(error.details?.triesLeft);
  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      // Sign-in counts the tries left; a password asked again when signed in does not.
      return triesLeft === undefined
        ? { kind: 'wrongPassword' }
        : { kind: 'wrongDetails', triesLeft };
    case 'RATE_LIMITED':
      return { kind: 'paused', minutes: minutesOf(error.retryAfterSeconds) };
    case 'SIGN_IN_LOCKED':
      return { kind: 'lockedReset' };
    case 'TWO_FACTOR_INVALID':
      return triesLeft === undefined ? { kind: 'codeWrong' } : { kind: 'wrongCode', triesLeft };
    case 'TWO_FACTOR_CHALLENGE_EXPIRED':
      return error.details?.reason === 'tooManyTries'
        ? { kind: 'tooManyCodes' }
        : { kind: 'expired' };
    case 'UNAUTHENTICATED':
      return { kind: 'expired' };
    case 'RESET_TOKEN_INVALID':
      return { kind: 'tokenInvalid' };
    default:
      return { kind: 'failed' };
  }
};

/** The problem to show; a failure nobody expected is also reported, so it is not lost. */
export const noticeProblem = (error: unknown): AuthProblem => {
  const problem = problemOf(error);
  if (problem.kind === 'failed') reportError(error);
  return problem;
};

/** Problems after which the step cannot go on: the sign-in starts again. */
export const endsTheStep = (problem: AuthProblem) =>
  problem.kind === 'tooManyCodes' || problem.kind === 'expired' || problem.kind === 'lockedReset';

/** The sign-in errors; scoped, as a `count` call on every dashboard word is too large to type-check. */
export type ErrorWords = TFunction<'translation', 'dashboardAuth.errors'>;

/** `failed` names what did not work: signing in, or anything else. */
export const describeProblem = (
  problem: AuthProblem,
  t: ErrorWords,
  failed: 'failed' | 'tryAgain' = 'failed',
) => {
  switch (problem.kind) {
    case 'wrongDetails':
      return t('wrongDetails', { count: problem.triesLeft });
    case 'paused':
      return t('locked', { count: problem.minutes });
    case 'lockedReset':
      return t('lockedReset');
    case 'wrongCode':
      return t('wrongCode', { count: problem.triesLeft });
    case 'codeWrong':
      return t('codeWrong');
    case 'tooManyCodes':
      return t('tooManyCodes');
    case 'expired':
      return t('expired');
    case 'wrongPassword':
      return t('wrongPassword');
    case 'tokenInvalid':
      return t('tokenInvalid');
    case 'failed':
      return t(failed);
  }
};

/** Two-factor is on already: the answer to the first code was lost, or another tab did it. */
export const isTwoFactorAlreadyOn = (error: unknown) =>
  isUplinkApiError(error) && error.code === 'TWO_FACTOR_ALREADY_ENABLED';

/** Where a full sign-in leads: an owner or admin without two-factor sets it up first. */
export const pageAfterSignIn = (session: StaffSession) =>
  session.twoFactorSetupRequired ? ('/login/two-factor' as const) : ('/overview' as const);
