import {
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  signInRequestSchema,
  type SignInRequest,
  type TwoFactorVerifyRequest,
  twoFactorVerifyRequestSchema,
} from '@uplink/contracts';
import type { StaffAuthApi } from '../auth-port.ts';
import { sampleAccountAuth } from './staff-auth-account.ts';
import {
  answerAuth,
  createAuthState,
  isRightCode,
  SAMPLE_STAFF_AUTH,
  SAMPLE_STAFF_AUTH_RULES,
  type SampleAuthState,
  sessionOf,
} from './staff-auth-state.ts';
import { parseInput, sampleError } from './store.ts';

export type SampleStaffAuthOptions = {
  readonly latencyMs?: number;
  readonly now?: () => Date;
  /** Starts signed in as this sample member (the dashboard's sample shell needs no sign-in). */
  readonly signedInAs?: 'team' | 'setup';
};

const pause = (state: SampleAuthState, at: number) => {
  state.passwordTriesLeft = SAMPLE_STAFF_AUTH_RULES.passwordTries;
  state.pausedUntil = at + SAMPLE_STAFF_AUTH_RULES.pauseSeconds * 1000;
  return sampleError('RATE_LIMITED', 'Too many requests.', {
    retryAfterSeconds: SAMPLE_STAFF_AUTH_RULES.pauseSeconds,
  });
};

const signIn = (state: SampleAuthState, request: SignInRequest) => {
  const { email, password } = parseInput(signInRequestSchema, request);
  const at = state.now().getTime();
  if (at < state.pausedUntil) {
    const retryAfterSeconds = Math.ceil((state.pausedUntil - at) / 1000);
    throw sampleError('RATE_LIMITED', 'Too many requests.', { retryAfterSeconds });
  }
  const member = state.accounts.get(email.trim().toLowerCase());
  if (member?.password !== password) {
    state.passwordTriesLeft -= 1;
    if (state.passwordTriesLeft <= 0) throw pause(state, at);
    throw sampleError('INVALID_CREDENTIALS', 'Email or password is wrong.', {
      triesLeft: state.passwordTriesLeft,
    });
  }
  state.passwordTriesLeft = SAMPLE_STAFF_AUTH_RULES.passwordTries;
  if (!member.hasTotp) {
    state.signedIn = member;
    return { status: 'signedIn' as const, session: sessionOf(state, member) };
  }
  state.challenge = {
    member,
    endsAt: at + SAMPLE_STAFF_AUTH_RULES.codeSeconds * 1000,
    triesLeft: SAMPLE_STAFF_AUTH_RULES.codeTries,
  };
  return { status: 'twoFactorRequired' as const };
};

const verifyTwoFactor = (state: SampleAuthState, request: TwoFactorVerifyRequest) => {
  const step = parseInput(twoFactorVerifyRequestSchema, request);
  const open = state.challenge;
  if (open === undefined || state.now().getTime() >= open.endsAt) {
    state.challenge = undefined;
    throw sampleError('TWO_FACTOR_CHALLENGE_EXPIRED', 'Sign in again.', { reason: 'expired' });
  }
  if (isRightCode(open.member, step)) {
    state.challenge = undefined;
    state.signedIn = open.member;
    return { session: sessionOf(state, open.member) };
  }
  open.triesLeft -= 1;
  if (open.triesLeft > 0) {
    throw sampleError('TWO_FACTOR_INVALID', 'The code is wrong.', { triesLeft: open.triesLeft });
  }
  state.challenge = undefined;
  throw sampleError('TWO_FACTOR_CHALLENGE_EXPIRED', 'Sign in again.', { reason: 'tooManyTries' });
};

const resetPassword = (state: SampleAuthState, request: unknown) => {
  const { token, newPassword } = parseInput(passwordResetConfirmSchema, request);
  const member = state.accounts.get(SAMPLE_STAFF_AUTH.email);
  if (state.resetTokenUsed || token !== SAMPLE_STAFF_AUTH.resetToken || member === undefined) {
    throw sampleError('RESET_TOKEN_INVALID', 'The link is wrong, used or expired.');
  }
  state.resetTokenUsed = true;
  member.password = newPassword;
  state.passwordTriesLeft = SAMPLE_STAFF_AUTH_RULES.passwordTries;
  state.pausedUntil = 0;
  state.signedIn = undefined;
};

/** The same steps and answers as `/v1/staff/auth`, in memory: lost on reload. */
export const createSampleStaffAuth = ({
  latencyMs = 0,
  now = () => new Date(),
  signedInAs,
}: SampleStaffAuthOptions = {}): StaffAuthApi => {
  const state = createAuthState({ latencyMs, now, signedInAs });
  return {
    signIn: (request, options) => answerAuth(state, options, () => signIn(state, request)),
    verifyTwoFactor: (request, options) =>
      answerAuth(state, options, () => verifyTwoFactor(state, request)),
    signOut: (options) =>
      answerAuth(state, options, () => {
        state.signedIn = undefined;
      }),
    getSession: (options) =>
      answerAuth(state, options, () =>
        state.signedIn === undefined ? null : sessionOf(state, state.signedIn),
      ),
    requestPasswordReset: (request, options) =>
      answerAuth(state, options, () => {
        parseInput(passwordResetRequestSchema, request);
      }),
    resetPassword: (request, options) =>
      answerAuth(state, options, () => {
        resetPassword(state, request);
      }),
    ...sampleAccountAuth(state),
  };
};

export { SAMPLE_STAFF_AUTH, SAMPLE_STAFF_AUTH_RULES } from './staff-auth-state.ts';
