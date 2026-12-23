import type { RateLimitRule } from '../../../shared/kernel/rate-limit.ts';

const QUARTER_HOUR = 15 * 60;
const HOUR = 60 * 60;

// Wrong passwords per account, and wrong passwords or codes per address. Past these, sign-in
// stops until the window ends, whether the password is right or not. The account counter uses
// the email as typed (after normalising), so an email with no account locks like a real one.
export const WRONG_PASSWORD_PER_ACCOUNT: RateLimitRule = {
  name: 'signIn.wrongPassword.account',
  limit: 5,
  windowSeconds: QUARTER_HOUR,
};
export const WRONG_SECRET_PER_IP: RateLimitRule = {
  name: 'signIn.wrongSecret.ip',
  limit: 20,
  windowSeconds: QUARTER_HOUR,
};

// Wrong codes per sign-in waiting for its code. The library ends such a sign-in at the same
// count; ours gives the tries left. The window covers the challenge's 10 minutes.
export const WRONG_CODE_PER_CHALLENGE: RateLimitRule = {
  name: 'signIn.wrongCode.challenge',
  limit: 5,
  windowSeconds: 10 * 60,
};

// Wrong codes while turning two-factor on, per member: the library does not count those.
export const WRONG_SETUP_CODE_PER_STAFF: RateLimitRule = {
  name: 'twoFactor.wrongSetupCode.staff',
  limit: 10,
  windowSeconds: QUARTER_HOUR,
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
