import { assertNever } from '../../../shared/kernel/assert-never.ts';
import { InvalidCredentialsError } from '../domain/auth-errors.ts';
import { isKnownDeviceOf } from '../domain/known-device.ts';
import {
  WRONG_PASSWORD_PER_ACCOUNT,
  WRONG_PASSWORD_PER_DEVICE,
  WRONG_SECRET_PER_IP,
} from '../domain/sign-in-limits.ts';
import { normalizeEmail, toActor, type StaffAccount } from '../domain/staff-account.ts';
import type { LimitUse } from './attempts.ts';
import type { AuthCookies, AuthGateway, CookieWrites, KnownDevices, SessionInfo } from './ports.ts';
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
  readonly devices: KnownDevices;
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
  const previous = await deps.gateway.session(cookies, { refresh: false });
  if (previous !== null) await deps.staff.endSession(previous.session.id);
};

/** After a full sign-in this browser becomes a known device of the member. */
export const withKnownDevice = (
  deps: SignInDependencies,
  signedIn: SignedInSession,
  cookies: CookieWrites,
): CookieWrites => [...cookies, ...deps.devices.remember(signedIn.staff)];

/**
 * Whether the browser carries a rightly signed device cookie, of anyone: a signature check, no
 * database. Enough to spare it the rough per-address cap; each use case still checks the device
 * belongs to the member it is about.
 */
export const createCarriesKnownDevice = (devices: KnownDevices) => (cookies: AuthCookies) =>
  devices.read(cookies) !== null;

/** The browser's known device, when it is one of this member's; null otherwise. */
export const knownDeviceOf = (
  devices: KnownDevices,
  cookies: AuthCookies,
  member: StaffAccount | null,
) => {
  const device = devices.read(cookies);
  return isKnownDeviceOf(device, member) ? device : null;
};

/**
 * Strangers who type the member's email all fill the email's limit and their address's. A
 * browser where the member finished a sign-in before counts only on a limit of its own, so
 * strangers cannot pause it, even from the same network. (A signed device cookie also skips the
 * rough per-address cap on the auth routes; see `createCarriesKnownDevice`.)
 */
const passwordLimits = (
  deps: SignInDependencies,
  cookies: AuthCookies,
  email: string,
  member: StaffAccount | null,
  meta: RequestMeta,
): [LimitUse, ...LimitUse[]] => {
  const device = knownDeviceOf(deps.devices, cookies, member);
  return device === null
    ? [
        { limit: WRONG_PASSWORD_PER_ACCOUNT, subject: email },
        { limit: WRONG_SECRET_PER_IP, subject: ipSubject(meta) },
      ]
    : [{ limit: WRONG_PASSWORD_PER_DEVICE, subject: `${email}:${device.deviceId}` }];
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
 * Email and password. The attempt counts against the email (or the known device) and the
 * address before the password is checked, so at most five wrong passwords per email ever reach
 * the check, even in parallel. A wrong email, a wrong password and a turned-off member look the
 * same, in the answer and in how long it takes (the library hashes the password either way).
 */
export const createSignIn =
  (deps: SignInDependencies) =>
  async (
    cookies: AuthCookies,
    input: { readonly email: string; readonly password: string },
    meta: RequestMeta,
  ): Promise<SignInOutcome> => {
    const email = normalizeEmail(input.email);
    const known = await deps.staff.findByEmail(email);
    const attempt = await startSecretCheck(deps, passwordLimits(deps, cookies, email, known, meta));
    const source = { origin: meta, member: known, actor: null };
    // A failure that is not an answer (the server is busy, the database is down) costs no try.
    const result = await deps.gateway
      .signIn({ email, password: input.password, userAgent: meta.userAgent })
      .catch(async (error: unknown) => {
        await attempt.succeeded();
        throw error;
      });
    if (result.kind === 'invalid' || result.kind === 'disabled') {
      // A turned-off member's right password counts as a wrong one; only the audit tells them apart.
      const failed =
        result.kind === 'invalid'
          ? await failSecret(deps, attempt, source, 'staff.signInFailed')
          : await failSecret(deps, attempt, source, 'staff.signInRefused', 'disabled');
      throw failed.refusal ?? new InvalidCredentialsError(failed.triesLeft[0] ?? 0);
    }
    await attempt.succeeded();
    switch (result.kind) {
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
        return {
          kind: 'signedIn',
          signedIn,
          cookies: withKnownDevice(deps, signedIn, result.cookies),
        };
      }
      default:
        return assertNever(result);
    }
  };
