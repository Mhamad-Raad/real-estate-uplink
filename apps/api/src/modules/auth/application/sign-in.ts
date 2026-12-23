import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { Clock } from '../../../shared/kernel/clock.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import {
  InvalidCredentialsError,
  StaffDisabledError,
  TwoFactorChallengeExpiredError,
  TwoFactorInvalidError,
} from '../domain/auth-errors.ts';
import {
  WRONG_CODE_PER_CHALLENGE,
  WRONG_PASSWORD_PER_ACCOUNT,
  WRONG_SECRET_PER_IP,
} from '../domain/sign-in-limits.ts';
import { normalizeEmail, type StaffAccount } from '../domain/staff-account.ts';
import { ensureBelowFailureLimits, recordFailures, type FailureLimit } from './failure-limits.ts';
import type {
  AuthCookies,
  AuthGateway,
  CookieWrites,
  FailureCounter,
  SessionInfo,
  StaffRepository,
} from './ports.ts';
import { ipSubject, type RequestMeta } from './request-meta.ts';
import { signedInSession, type SignedInSession } from './signed-in-session.ts';

export type SignInDependencies = {
  readonly gateway: AuthGateway;
  readonly staff: StaffRepository;
  readonly failures: FailureCounter;
  readonly audit: AuditTrail;
  readonly clock: Clock;
};

export type SignInOutcome =
  | { readonly kind: 'twoFactorRequired'; readonly cookies: CookieWrites }
  | {
      readonly kind: 'signedIn';
      readonly signedIn: SignedInSession;
      readonly cookies: CookieWrites;
    };

const signInAudit = (action: string, staff: StaffAccount | null) => ({
  action,
  entity: 'staff',
  // A sign-in with an email nobody has is kept too, without the email itself.
  entityId: staff?.id ?? 'unknown',
  before: null,
  after: { outcome: action },
});

const loadSignedIn = async (deps: SignInDependencies, session: SessionInfo) => {
  const staff = await deps.staff.findById(session.staffId);
  if (staff === null) throw new Error('Signed in as a staff member who does not exist');
  return signedInSession(staff, session);
};

/**
 * Email and password. Too many wrong passwords for the email or the address stop sign-in for a
 * while, before the password is even checked. A wrong email and a wrong password look the same,
 * in the answer and in how long it takes (the library hashes the password either way).
 */
export const createSignIn =
  (deps: SignInDependencies) =>
  async (
    input: { readonly email: string; readonly password: string },
    meta: RequestMeta,
  ): Promise<SignInOutcome> => {
    const email = normalizeEmail(input.email);
    const limits: [FailureLimit, FailureLimit] = [
      { rule: WRONG_PASSWORD_PER_ACCOUNT, subject: email },
      { rule: WRONG_SECRET_PER_IP, subject: ipSubject(meta) },
    ];
    await ensureBelowFailureLimits(deps.failures, deps.clock, limits);
    const known = await deps.staff.findByEmail(email);
    const result = await deps.gateway.signIn({
      email,
      password: input.password,
      userAgent: meta.userAgent,
    });
    switch (result.kind) {
      case 'invalid': {
        await deps.audit.recordAnonymousWrite(meta, signInAudit('staff.signInFailed', known));
        throw new InvalidCredentialsError(await recordFailures(deps.failures, deps.clock, limits));
      }
      case 'disabled':
        await deps.audit.recordAnonymousWrite(meta, signInAudit('staff.signInRefused', known));
        throw new StaffDisabledError();
      case 'twoFactorRequired':
        await deps.audit.recordAnonymousWrite(meta, signInAudit('staff.signInPassword', known));
        return { kind: 'twoFactorRequired', cookies: result.cookies };
      case 'signedIn': {
        const signedIn = await loadSignedIn(deps, result.session);
        await deps.audit.recordAnonymousWrite(meta, signInAudit('staff.signIn', signedIn.staff));
        return { kind: 'signedIn', signedIn, cookies: result.cookies };
      }
      default:
        return assertNever(result);
    }
  };

const recordChallengeFailure = async (deps: SignInDependencies, limit: FailureLimit) =>
  limit.rule.limit - (await deps.failures.record(limit.rule, limit.subject));

export type TwoFactorInput = { readonly method: 'totp' | 'backup'; readonly code: string };

export type TwoFactorOutcome = {
  readonly signedIn: SignedInSession;
  readonly cookies: CookieWrites;
};

/**
 * The second step, with the cookie the first step set. Wrong codes count against the address;
 * the library also limits wrong codes per sign-in and per account.
 */
export const createVerifyTwoFactor =
  (deps: SignInDependencies) =>
  async (
    cookies: AuthCookies,
    input: TwoFactorInput,
    meta: RequestMeta,
  ): Promise<TwoFactorOutcome> => {
    const challenge = deps.gateway.challengeOf(cookies);
    if (challenge === null) throw new TwoFactorChallengeExpiredError('expired');
    const limits: [FailureLimit, FailureLimit] = [
      { rule: WRONG_CODE_PER_CHALLENGE, subject: challenge },
      { rule: WRONG_SECRET_PER_IP, subject: ipSubject(meta) },
    ];
    const [perChallenge, perIp] = limits;
    // The library ends a sign-in after its own count of wrong codes; this one does not rely on it.
    const wrongCodes = await deps.failures.count(perChallenge.rule, perChallenge.subject);
    if (wrongCodes >= perChallenge.rule.limit) {
      throw new TwoFactorChallengeExpiredError('tooManyTries');
    }
    await ensureBelowFailureLimits(deps.failures, deps.clock, [perIp]);
    const result = await deps.gateway.verifyTwoFactor({ cookies, ...input });
    switch (result.kind) {
      case 'invalid': {
        await recordFailures(deps.failures, deps.clock, [perIp]);
        const triesLeft = await recordChallengeFailure(deps, perChallenge);
        if (triesLeft <= 0) throw new TwoFactorChallengeExpiredError('tooManyTries');
        throw new TwoFactorInvalidError(triesLeft);
      }
      case 'expired':
        throw new TwoFactorChallengeExpiredError(result.reason);
      case 'disabled':
        throw new StaffDisabledError();
      case 'signedIn': {
        const signedIn = await loadSignedIn(deps, result.session);
        const action = input.method === 'backup' ? 'staff.signInBackupCode' : 'staff.signIn';
        await deps.audit.recordAnonymousWrite(meta, signInAudit(action, signedIn.staff));
        return { signedIn, cookies: result.cookies };
      }
      default:
        return assertNever(result);
    }
  };
