import type { Database } from '@uplink/db';
import type {
  AuthCookies,
  AuthGateway,
  Challenge,
  CookieWrites,
  GatewaySignIn,
  GatewayTwoFactor,
} from '../application/ports.ts';
import { createAccountCalls } from './better-auth-account.ts';
import {
  codeOf,
  cookiesAfter,
  headersOf,
  LOST_RACE,
  readSession,
  WRONG_CODE,
  WRONG_PASSWORD,
  writesOf,
} from './better-auth-calls.ts';
import { STAFF_DISABLED_CODE, type StaffAuth } from './better-auth.ts';
import { createTotpReplacement } from './totp-replacement.ts';

// The sign-in has no app code set up to check: start again.
const CHALLENGE_GONE = new Set(['TOTP_NOT_ENABLED']);
// The challenge was there a moment ago (`challengeOf` found it), so a parallel request with the
// same sign-in used it, or spent the same backup code first.
const LOST_TO_PARALLEL = new Set(['INVALID_TWO_FACTOR_COOKIE', LOST_RACE]);
const NO_BACKUP_CODES = 'BACKUP_CODES_NOT_ENABLED';
const TOO_MANY_TRIES = new Set([
  'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE',
  'ACCOUNT_TEMPORARILY_LOCKED',
]);

// `__Host-uplink.two_factor` with secure cookies (production), else `uplink.two_factor`; the
// other name is never read, so a cookie set without the prefix cannot stand in for it.
const challengeCookie = (secure: boolean) =>
  secure
    ? /(?:^|;\s*)(__Host-uplink\.two_factor)=([^;]+)/
    : /(?:^|;\s*)(uplink\.two_factor)=([^;]+)/;

const decoded = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch (error) {
    if (error instanceof URIError) return null;
    throw error;
  }
};

/**
 * The sign-in waiting for a code, from its cookie: `<id>.<signature>`. Its row in the library's
 * store names the member, and only someone holding the cookie knows the id. The library still
 * checks the signature when the code is verified.
 */
const challengeWith =
  ({ auth, secureCookies }: StaffAuth) =>
  async (cookies: AuthCookies): Promise<Challenge | null> => {
    const [, name, raw] = challengeCookie(secureCookies).exec(cookies.header ?? '') ?? [];
    if (name === undefined || raw === undefined) return null;
    const value = decoded(raw);
    const dot = value?.lastIndexOf('.') ?? -1;
    if (value === null || dot <= 0) return null;
    const key = value.slice(0, dot);
    const context = await auth.$context;
    const found = await context.internalAdapter.findVerificationValue(key);
    if (found === null || found.expiresAt.getTime() <= Date.now()) return null;
    return { key, staffId: found.value, cookies: { header: `${name}=${raw}` } };
  };

/** After a sign-in step set the session cookie, reads the session it made. */
const signedIn = async (staffAuth: StaffAuth, writes: CookieWrites) => {
  const found = await readSession(staffAuth, cookiesAfter(writes));
  if (found === null) throw new Error('Sign-in made no session');
  return { kind: 'signedIn' as const, session: found.session, cookies: writes };
};

const signInWith =
  (staffAuth: StaffAuth): AuthGateway['signIn'] =>
  async ({ email, password, userAgent }) => {
    try {
      const { headers, response } = await staffAuth.auth.api.signInEmail({
        body: { email, password, rememberMe: true },
        headers: new Headers(userAgent === null ? {} : { 'user-agent': userAgent }),
        returnHeaders: true,
      });
      const writes = writesOf(headers);
      if ('twoFactorRedirect' in response) {
        return { kind: 'twoFactorRequired', cookies: writes } satisfies GatewaySignIn;
      }
      return await signedIn(staffAuth, writes);
    } catch (error) {
      const code = codeOf(error);
      if (code === STAFF_DISABLED_CODE) return { kind: 'disabled' };
      if (WRONG_PASSWORD.has(code)) return { kind: 'invalid' };
      throw error;
    }
  };

const twoFactorFailure = (errorCode: string): GatewayTwoFactor | null => {
  if (errorCode === STAFF_DISABLED_CODE) return { kind: 'disabled' };
  if (WRONG_CODE.has(errorCode) || errorCode === NO_BACKUP_CODES) return { kind: 'invalid' };
  if (LOST_TO_PARALLEL.has(errorCode)) return { kind: 'taken' };
  if (CHALLENGE_GONE.has(errorCode)) return { kind: 'expired', reason: 'expired' };
  if (TOO_MANY_TRIES.has(errorCode)) return { kind: 'expired', reason: 'tooManyTries' };
  return null;
};

const verifyTwoFactorWith =
  (staffAuth: StaffAuth): AuthGateway['verifyTwoFactor'] =>
  async ({ challenge, method, code }) => {
    const { auth, hashBackupCode } = staffAuth;
    try {
      // Only the challenge's own cookie goes to the library, never the rest of the browser's.
      const headers = headersOf(challenge.cookies);
      const { headers: written } =
        method === 'totp'
          ? await auth.api.verifyTOTP({ body: { code }, headers, returnHeaders: true })
          : await auth.api.verifyBackupCode({
              body: { code: hashBackupCode(code) },
              headers,
              returnHeaders: true,
            });
      return await signedIn(staffAuth, writesOf(written));
    } catch (error) {
      const failure = twoFactorFailure(codeOf(error));
      if (failure === null) throw error;
      return failure;
    }
  };

/** Uses Better Auth's server calls; its HTTP routes are never mounted. */
export const createBetterAuthGateway = (staffAuth: StaffAuth, db: Database): AuthGateway => ({
  signIn: signInWith(staffAuth),
  challengeOf: challengeWith(staffAuth),
  endChallenge: async (challenge) => {
    const context = await staffAuth.auth.$context;
    await context.internalAdapter.deleteVerificationByIdentifier(challenge.key);
  },
  verifyTwoFactor: verifyTwoFactorWith(staffAuth),
  session: async (cookies, read) => readSession(staffAuth, cookies, read),
  signOut: async (cookies) => {
    const { headers } = await staffAuth.auth.api.signOut({
      headers: headersOf(cookies),
      returnHeaders: true,
    });
    return writesOf(headers);
  },
  ...createAccountCalls(staffAuth),
  ...createTotpReplacement(staffAuth, db),
});
