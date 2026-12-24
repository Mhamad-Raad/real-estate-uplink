import type { RateLimitRule } from '../../../shared/kernel/rate-limit.ts';

const QUARTER_HOUR = 15 * 60;
const HOUR = 60 * 60;

/**
 * What happens once a limit on wrong secrets is used up:
 * - `none`: nothing more; the subject itself ends (a sign-in waiting for its code).
 * - `fixed`: a pause of one window, every time.
 * - `growing`: a pause, longer each time in a day (the slow-down of PLAN §10).
 * - `untilReset`: the same, but the third pause in a day holds until a password reset.
 */
export type PauseKind = 'none' | 'fixed' | 'growing' | 'untilReset';

/** At most `limit` wrong secrets (passwords or codes) per `windowSeconds` for one subject. */
export type SecretLimit = RateLimitRule & { readonly pause: PauseKind };

// Wrong sign-in passwords per email, from browsers that are not a known device of the member.
// An email with no account counts like a real one. Anyone can type an email, so this pause
// stays short and never grows: a stranger can keep it paused, but only for strangers, since
// the member's own known browsers count on their own limit below.
export const WRONG_PASSWORD_PER_ACCOUNT: SecretLimit = {
  name: 'signIn.wrongPassword.account',
  limit: 5,
  windowSeconds: QUARTER_HOUR,
  pause: 'fixed',
};

// Wrong sign-in passwords per email from one known device: a browser where the member finished
// a sign-in before. Only that browser fills it, so it can grow.
export const WRONG_PASSWORD_PER_DEVICE: SecretLimit = {
  name: 'signIn.wrongPassword.device',
  limit: 5,
  windowSeconds: QUARTER_HOUR,
  pause: 'growing',
};

// Wrong passwords typed again by a signed-in member (to change it, or two-factor), per member.
export const WRONG_PASSWORD_AGAIN_PER_STAFF: SecretLimit = {
  name: 'account.wrongPassword.staff',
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

// Wrong codes from a signed-in member: turning two-factor on, moving it to a new phone, or
// asking for new backup codes.
export const WRONG_SETUP_CODE_PER_STAFF: SecretLimit = {
  name: 'twoFactor.wrongSetupCode.staff',
  limit: 10,
  windowSeconds: QUARTER_HOUR,
  pause: 'growing',
};

// Reset requests, so nobody can flood a staff member's inbox or probe many emails.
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

// Reset requests from a known device of the member: they skip the per-email limit and the
// daily cap, which a stranger can use up, and count here instead.
export const RESET_REQUEST_PER_DEVICE: SecretLimit = {
  name: 'passwordReset.device',
  limit: 3,
  windowSeconds: HOUR,
  pause: 'growing',
};

// Reset emails sent to one member from their known devices in a day, all devices together. Apart
// from the cap strangers can fill, so they cannot use it up; it still bounds how many links (and
// so code guesses) whoever holds the inbox and a device gets.
export const RESET_REQUEST_PER_STAFF_DEVICES_DAY: SecretLimit = {
  name: 'passwordReset.devices.staff',
  limit: 5,
  windowSeconds: 24 * HOUR,
  pause: 'none',
};

// Set-password links an owner sends from the team page, per owner.
export const PASSWORD_LINK_PER_OWNER: RateLimitRule = {
  name: 'team.passwordLink.owner',
  limit: 10,
  windowSeconds: HOUR,
};

// Reset emails actually sent to one member in a day; past it, requests are taken but send none.
export const RESET_EMAIL_PER_STAFF_DAY: RateLimitRule = {
  name: 'passwordReset.email.staff',
  limit: 5,
  windowSeconds: 24 * HOUR,
};

/** No new reset link while one sent this recently can still be used. */
export const RESET_EMAIL_GAP_SECONDS = QUARTER_HOUR;

/** At most one "sign-in paused" email per member in this time. */
export const PAUSE_EMAIL_GAP_SECONDS = 24 * HOUR;

/** How long an authenticator code stays used: its own 30 s plus the step before and after. */
export const USED_CODE_SECONDS = 90;
