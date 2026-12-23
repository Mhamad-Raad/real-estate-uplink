import type { SecretLimit } from './sign-in-limits.ts';

const DAY_SECONDS = 24 * 60 * 60;
/** How long a pause that waits for a reset is kept for a subject nobody resets (no account). */
const UNTIL_RESET_KEPT_SECONDS = 30 * DAY_SECONDS;

/** The third pause within a day of the first one holds until a reset (for `untilReset`). */
export const PAUSES_BEFORE_RESET = 3;

/** A subject's pauses in the current day. */
export type Pause = {
  readonly locks: number;
  readonly firstLockedAt: Date;
  readonly lockedUntil: Date;
  readonly untilReset: boolean;
};

export type PauseState =
  | { readonly kind: 'open' }
  | { readonly kind: 'paused'; readonly seconds: number }
  | { readonly kind: 'untilReset' };

const plusSeconds = (at: Date, seconds: number) => new Date(at.getTime() + seconds * 1000);

/**
 * A `fixed` pause lasts one window. Otherwise each pause in a day lasts twice the one before
 * (one window, two, four…), at most a day.
 */
export const nextPause = (limit: SecretLimit, previous: Pause | null, now: Date): Pause => {
  const sameDay =
    previous !== null && now.getTime() - previous.firstLockedAt.getTime() < DAY_SECONDS * 1000;
  const locks = sameDay ? previous.locks + 1 : 1;
  const growth = limit.pause === 'fixed' ? 1 : 2 ** (locks - 1);
  const seconds = Math.min(limit.windowSeconds * growth, DAY_SECONDS);
  return {
    locks,
    firstLockedAt: sameDay ? previous.firstLockedAt : now,
    lockedUntil: plusSeconds(now, seconds),
    untilReset: limit.pause === 'untilReset' && locks >= PAUSES_BEFORE_RESET,
  };
};

export const pauseState = (pause: Pause | null, now: Date): PauseState => {
  if (pause === null) return { kind: 'open' };
  if (pause.untilReset) return { kind: 'untilReset' };
  const left = pause.lockedUntil.getTime() - now.getTime();
  return left > 0 ? { kind: 'paused', seconds: Math.ceil(left / 1000) } : { kind: 'open' };
};

/** When a pause row can go: once it no longer counts towards the day, or ever matters. */
export const pauseExpiresAt = (pause: Pause): Date => {
  if (pause.untilReset) return plusSeconds(pause.firstLockedAt, UNTIL_RESET_KEPT_SECONDS);
  const dayEnd = plusSeconds(pause.firstLockedAt, DAY_SECONDS);
  return dayEnd > pause.lockedUntil ? dayEnd : pause.lockedUntil;
};
