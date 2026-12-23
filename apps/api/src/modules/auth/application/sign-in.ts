import { assertNever } from '../../../shared/kernel/assert-never.ts';
import { InvalidCredentialsError, StaffDisabledError } from '../domain/auth-errors.ts';
import { WRONG_PASSWORD_PER_ACCOUNT, WRONG_SECRET_PER_IP } from '../domain/sign-in-limits.ts';
import { normalizeEmail, toActor } from '../domain/staff-account.ts';
import type { AuthCookies, AuthGateway, CookieWrites, OneUseMarks, SessionInfo } from './ports.ts';
import { ipSubject, type RequestMeta } from './request-meta.ts';
import {
  failSecret,
  recordAuthEvent,
  startSecretCheck,
  type SecretCheckDependencies,
} from './secret-checks.ts';
import { signedInSession, type SignedInSession } from './signed-in-session.ts';

export type SignInDependencies = SecretCheckDependencies & {
  readonly gateway: AuthGateway;
  readonly marks: OneUseMarks;
};

export type SignInOutcome =
  | { readonly kind: 'twoFactorRequired'; readonly cookies: CookieWrites }
  | {
      readonly kind: 'signedIn';
      readonly signedIn: SignedInSession;
      readonly cookies: CookieWrites;
    };

export const loadSignedIn = async (deps: SignInDependencies, session: SessionInfo) => {
  const staff = await deps.staff.findById(session.staffId);
  if (staff === null) throw new Error('Signed in as a staff member who does not exist');
  return signedInSession(staff, session);
};

/** A new sign-in replaces the one this browser had, so an old session never lingers. */
export const endPreviousSession = async (deps: SignInDependencies, cookies: AuthCookies) => {
  const previous = await deps.gateway.session(cookies);
  if (previous !== null) await deps.staff.endSession(previous.session.id);
};

/** The member is signed in: the entry names them as the one acting. */
export const recordSignIn = async (
  deps: SignInDependencies,
  signedIn: SignedInSession,
  meta: RequestMeta,
  action: string,
) =>
  recordAuthEvent(
    deps.audit,
    { origin: meta, member: signedIn.staff, actor: toActor(signedIn.staff) },
    { action, after: { outcome: action } },
  );

/**
 * Email and password. The attempt counts against the email and the address before the
 * password is checked, so at most five wrong passwords per email ever reach the check, even in
 * parallel. A wrong email and a wrong password look the same, in the answer and in how long it
 * takes (the library hashes the password either way).
 */
export const createSignIn =
  (deps: SignInDependencies) =>
  async (
    cookies: AuthCookies,
    input: { readonly email: string; readonly password: string },
    meta: RequestMeta,
  ): Promise<SignInOutcome> => {
    const email = normalizeEmail(input.email);
    const attempt = await startSecretCheck(deps, [
      { limit: WRONG_PASSWORD_PER_ACCOUNT, subject: email },
      { limit: WRONG_SECRET_PER_IP, subject: ipSubject(meta) },
    ]);
    const known = await deps.staff.findByEmail(email);
    const source = { origin: meta, member: known, actor: null };
    const result = await deps.gateway.signIn({
      email,
      password: input.password,
      userAgent: meta.userAgent,
    });
    if (result.kind === 'invalid') {
      const failed = await failSecret(deps, attempt, source, 'staff.signInFailed');
      throw failed.refusal ?? new InvalidCredentialsError(failed.triesLeft[0] ?? 0);
    }
    await attempt.succeeded();
    switch (result.kind) {
      case 'disabled':
        await recordAuthEvent(deps.audit, source, {
          action: 'staff.signInRefused',
          after: { outcome: 'disabled' },
        });
        throw new StaffDisabledError();
      case 'twoFactorRequired':
        await endPreviousSession(deps, cookies);
        await recordAuthEvent(deps.audit, source, {
          action: 'staff.signInPassword',
          after: { outcome: 'twoFactorRequired' },
        });
        return { kind: 'twoFactorRequired', cookies: result.cookies };
      case 'signedIn': {
        await endPreviousSession(deps, cookies);
        const signedIn = await loadSignedIn(deps, result.session);
        await recordSignIn(deps, signedIn, meta, 'staff.signIn');
        return { kind: 'signedIn', signedIn, cookies: result.cookies };
      }
      default:
        return assertNever(result);
    }
  };
