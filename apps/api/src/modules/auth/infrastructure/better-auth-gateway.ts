import type {
  AuthGateway,
  CookieWrites,
  GatewaySignIn,
  GatewayTwoFactor,
} from '../application/ports.ts';
import { createAccountCalls } from './better-auth-account.ts';
import {
  codeOf,
  cookiesAfter,
  headersOf,
  readSession,
  WRONG_CODE,
  WRONG_PASSWORD,
  writesOf,
} from './better-auth-calls.ts';
import { STAFF_DISABLED_CODE, type StaffAuth } from './better-auth.ts';

// The challenge cookie is missing or used, or had too many wrong codes: start again.
const CHALLENGE_GONE = new Set(['INVALID_TWO_FACTOR_COOKIE', 'TOTP_NOT_ENABLED']);
const TOO_MANY_TRIES = new Set([
  'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE',
  'ACCOUNT_TEMPORARILY_LOCKED',
]);

// `uplink.two_factor`, or `__Secure-uplink.two_factor` with secure cookies.
const CHALLENGE_COOKIE = /(?:^|;\s*)(?:__Secure-)?uplink\.two_factor=([^;]+)/;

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
  if (WRONG_CODE.has(errorCode)) return { kind: 'invalid' };
  if (CHALLENGE_GONE.has(errorCode)) return { kind: 'expired', reason: 'expired' };
  if (TOO_MANY_TRIES.has(errorCode)) return { kind: 'expired', reason: 'tooManyTries' };
  return null;
};

const verifyTwoFactorWith =
  (staffAuth: StaffAuth): AuthGateway['verifyTwoFactor'] =>
  async ({ cookies, method, code }) => {
    const { auth, hashBackupCode } = staffAuth;
    try {
      const headers = headersOf(cookies);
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
export const createBetterAuthGateway = (staffAuth: StaffAuth): AuthGateway => ({
  signIn: signInWith(staffAuth),
  challengeOf: (cookies) => CHALLENGE_COOKIE.exec(cookies.header ?? '')?.[1] ?? null,
  verifyTwoFactor: verifyTwoFactorWith(staffAuth),
  session: async (cookies) => readSession(staffAuth, cookies),
  signOut: async (cookies) => {
    const { headers } = await staffAuth.auth.api.signOut({
      headers: headersOf(cookies),
      returnHeaders: true,
    });
    return writesOf(headers);
  },
  ...createAccountCalls(staffAuth),
});
