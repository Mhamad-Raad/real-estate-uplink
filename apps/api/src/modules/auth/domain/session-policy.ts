const DAY_SECONDS = 24 * 60 * 60;

// PLAN §10: a session ends after 7 days without use, and 30 days after sign-in at the latest.
export const SESSION_IDLE_SECONDS = 7 * DAY_SECONDS;
export const SESSION_MAX_SECONDS = 30 * DAY_SECONDS;
/** How often a used session moves its end forward; less often saves a write per request. */
export const SESSION_REFRESH_SECONDS = DAY_SECONDS;

/** Links that set a password: a reset is used at once, an invite may wait a few days. */
export const RESET_LINK_SECONDS = 60 * 60;
export const INVITE_LINK_SECONDS = 3 * DAY_SECONDS;

/** Whether a session is past its hard limit, however recently it was used. */
export const isPastMaxAge = (signedInAt: Date, now: Date) =>
  now.getTime() - signedInAt.getTime() >= SESSION_MAX_SECONDS * 1000;

/** The latest a session can end: idle expiry moves forward with use, but never past 30 days. */
export const sessionEndsAt = (signedInAt: Date, idleExpiresAt: Date) => {
  const max = new Date(signedInAt.getTime() + SESSION_MAX_SECONDS * 1000);
  return idleExpiresAt < max ? idleExpiresAt : max;
};

/** How long a new app secret waits for its first code. */
export const PENDING_SECRET_SECONDS = 10 * 60;

/** How long a browser stays a known device after a full sign-in on it. */
export const KNOWN_DEVICE_SECONDS = 90 * DAY_SECONDS;
