import type { RateLimitRule } from '../../../shared/kernel/rate-limit.ts';

const QUARTER_HOUR = 15 * 60;
const HOUR = 60 * 60;

/**
 * What happens once a limit on wrong secrets is used up:
 * - `none`: nothing more; the subject itself ends (a sign-in waiting for its code).
 * - `growing`: a pause, longer each time in a day (the slow-down of PLAN §10).
 * - `untilReset`: the same, but the third pause in a day holds until a password reset.
 */
export type PauseKind = 'none' | 'growing' | 'untilReset';

/** At most `limit` wrong secrets (passwords or codes) per `windowSeconds` for one subject. */
export type SecretLimit = RateLimitRule & { readonly pause: PauseKind };

// Wrong passwords per email, wherever a password is typed (sign-in, or again to change it or
// two-factor). An email with no account counts like a real one. It pauses but never needs a
// reset: anyone can type an email, so that would let a stranger lock the owner out.
export const WRONG_PASSWORD_PER_ACCOUNT: SecretLimit = {
  name: 'signIn.wrongPassword.account',
  limit: 5,
  windowSeconds: QUARTER_HOUR,
  pause: 'growing',
};

// Wrong passwords or codes per address.
export const WRONG_SECRET_PER_IP: SecretLimit = {
  name: 'signIn.wrongSecret.ip',
  limit: 20,
  windowSeconds: QUARTER_HOUR,
  pause: 'growing',
};

// Wrong codes per sign-in waiting for its code; at the limit that sign-in ends.
export const WRONG_CODE_PER_CHALLENGE: SecretLimit = {
  name: 'signIn.wrongCode.challenge',
  limit: 5,
  windowSeconds: 10 * 60,
  pause: 'none',
};

// Wrong codes per member, across sign-ins. Only someone who knows the password gets this far,
// so here the third pause in a day holds until the member resets their password.
export const WRONG_CODE_PER_STAFF: SecretLimit = {
  name: 'signIn.wrongCode.staff',
  limit: 10,
  windowSeconds: QUARTER_HOUR,
  pause: 'untilReset',
};

// Wrong codes from a signed-in member turning two-factor on or moving it to a new phone.
export const WRONG_SETUP_CODE_PER_STAFF: SecretLimit = {
  name: 'twoFactor.wrongSetupCode.staff',
  limit: 10,
  windowSeconds: QUARTER_HOUR,
  pause: 'growing',
};

// Reset emails, so nobody can flood a staff member's inbox or probe many emails.
export const RESET_REQUEST_PER_ACCOUNT: RateLimitRule = {
  name: 'passwordReset.account',
  limit: 3,
  windowSeconds: HOUR,
};
export const RESET_REQUEST_PER_IP: RateLimitRule = {
  name: 'passwordReset.ip',
  limit: 10,
  windowSeconds: HOUR,
};

/** How long an authenticator code stays used: its own 30 s plus the step before and after. */
export const USED_CODE_SECONDS = 90;
