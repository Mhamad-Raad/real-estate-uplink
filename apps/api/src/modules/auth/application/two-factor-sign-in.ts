import { assertNever } from '../../../shared/kernel/assert-never.ts';
import { RateLimitedError } from '../../../shared/kernel/errors.ts';
import {
  StaffDisabledError,
  TwoFactorChallengeExpiredError,
  TwoFactorInvalidError,
  type ChallengeEnd,
} from '../domain/auth-errors.ts';
import {
  USED_CODE_SECONDS,
  WRONG_CODE_PER_CHALLENGE,
  WRONG_CODE_PER_STAFF,
  WRONG_SECRET_PER_IP,
} from '../domain/sign-in-limits.ts';
import { takeAttempt, type Attempt } from './attempts.ts';
import type { AuthCookies, Challenge, CookieWrites, GatewayTwoFactor } from './ports.ts';
import { ipSubject, type RequestMeta } from './request-meta.ts';
import {
  failSecret,
  recordAuthEvent,
  startSecretCheck,
  type SecretSource,
} from './secret-checks.ts';
import { loadSignedIn, recordSignIn, withKnownDevice, type SignInDependencies } from './sign-in.ts';
import type { SignedInSession } from './signed-in-session.ts';

export type TwoFactorInput = { readonly method: 'totp' | 'backup'; readonly code: string };

export type TwoFactorOutcome = {
  readonly signedIn: SignedInSession;
  readonly cookies: CookieWrites;
};

type Step = {
  readonly deps: SignInDependencies;
  readonly challenge: Challenge;
  readonly source: SecretSource;
  readonly perChallenge: Attempt;
  readonly perMember: Attempt;
};

/** Too many wrong codes end the sign-in for good: the library's own row goes too. */
const endChallenge = async (
  deps: SignInDependencies,
  challenge: Challenge,
  source: SecretSource,
  reason: ChallengeEnd,
): Promise<never> => {
  if (reason === 'tooManyTries') await deps.gateway.endChallenge(challenge);
  await recordAuthEvent(deps.audit, source, {
    action: 'staff.twoFactorChallengeEnded',
    after: { reason },
  });
  throw new TwoFactorChallengeExpiredError(reason);
};

const giveBack = async (step: Step) => {
  await Promise.all([step.perChallenge.succeeded(), step.perMember.succeeded()]);
};

const wrongCode = async (step: Step, action: string): Promise<never> => {
  const challenge = await step.perChallenge.failed();
  const member = await failSecret(step.deps, step.perMember, step.source, action);
  if (member.refusal !== null) throw member.refusal;
  const left = challenge.triesLeft[0] ?? 0;
  if (left <= 0) return endChallenge(step.deps, step.challenge, step.source, 'tooManyTries');
  throw new TwoFactorInvalidError(left);
};

/**
 * A code that already signed someone in: the session it just made ends. The library used up
 * the sign-in on it, so the answer is to start again.
 */
const reusedCode = async (step: Step, sessionId: string): Promise<never> => {
  await step.deps.staff.endSession(sessionId);
  await step.perChallenge.succeeded();
  const member = await failSecret(
    step.deps,
    step.perMember,
    step.source,
    'staff.twoFactorCodeReused',
  );
  throw member.refusal ?? new TwoFactorChallengeExpiredError('expired');
};

/** Each authenticator code works once: a copied code is refused for its whole lifetime. */
const isFreshCode = (step: Step, input: TwoFactorInput) =>
  input.method === 'backup' ||
  step.deps.marks.take(`totp:${step.challenge.staffId}:${input.code}`, USED_CODE_SECONDS);

const finish = async (
  step: Step,
  input: TwoFactorInput,
  result: GatewayTwoFactor,
  meta: RequestMeta,
): Promise<TwoFactorOutcome> => {
  switch (result.kind) {
    case 'invalid':
      return wrongCode(step, 'staff.twoFactorFailed');
    case 'expired':
      await giveBack(step);
      return endChallenge(step.deps, step.challenge, step.source, result.reason);
    case 'taken':
      await giveBack(step);
      throw new TwoFactorInvalidError();
    case 'disabled':
      await giveBack(step);
      throw new StaffDisabledError();
    case 'signedIn': {
      if (!(await isFreshCode(step, input))) return reusedCode(step, result.session.id);
      await giveBack(step);
      const signedIn = await loadSignedIn(step.deps, result.session);
      const action = input.method === 'backup' ? 'staff.signInBackupCode' : 'staff.signIn';
      await recordSignIn(step.deps, signedIn, meta, action);
      return { signedIn, cookies: withKnownDevice(step.deps, signedIn, result.cookies) };
    }
    default:
      return assertNever(result);
  }
};

/** The sign-in's own count first: once it is spent, that sign-in is over, whatever the code. */
const takeChallengeAttempt = async (
  deps: SignInDependencies,
  challenge: Challenge,
  source: SecretSource,
) => {
  try {
    return await takeAttempt(deps.attempts, deps.clock, [
      { limit: WRONG_CODE_PER_CHALLENGE, subject: challenge.key },
    ]);
  } catch (error) {
    if (!(error instanceof RateLimitedError)) throw error;
    return endChallenge(deps, challenge, source, 'tooManyTries');
  }
};

/**
 * The second step, with the cookie the first step set. Wrong codes count per sign-in, per member
 * (across sign-ins; pausing, then locked until a reset) and per address, before the code is
 * checked.
 */
export const createVerifyTwoFactor =
  (deps: SignInDependencies) =>
  async (
    cookies: AuthCookies,
    input: TwoFactorInput,
    meta: RequestMeta,
  ): Promise<TwoFactorOutcome> => {
    const challenge = await deps.gateway.challengeOf(cookies);
    if (challenge === null) throw new TwoFactorChallengeExpiredError('expired');
    const member = await deps.staff.findById(challenge.staffId);
    const source = { origin: meta, member, actor: null };
    const perChallenge = await takeChallengeAttempt(deps, challenge, source);
    const perMember = await startSecretCheck(deps, [
      { limit: WRONG_CODE_PER_STAFF, subject: challenge.staffId },
      { limit: WRONG_SECRET_PER_IP, subject: ipSubject(meta) },
    ]).catch(async (error: unknown) => {
      await perChallenge.succeeded();
      throw error;
    });
    const step = { deps, challenge, source, perChallenge, perMember };
    const result = await deps.gateway.verifyTwoFactor({ challenge, ...input });
    return finish(step, input, result, meta);
  };
