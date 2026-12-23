import type { Clock } from '../../../shared/kernel/clock.ts';
import { RateLimitedError } from '../../../shared/kernel/errors.ts';
import { windowOf } from '../../../shared/kernel/rate-limit.ts';
import { SignInLockedError } from '../domain/auth-errors.ts';
import { nextPause, pauseState, type Pause } from '../domain/pause-policy.ts';
import type { SecretLimit } from '../domain/sign-in-limits.ts';
import type { AttemptStore } from './ports.ts';

/** One limit applied to one subject (an email, a member, an address, a sign-in). */
export type LimitUse = { readonly limit: SecretLimit; readonly subject: string };

export type FailedAttempt = {
  /** Tries left on each limit, in the order given, after this failure. */
  readonly triesLeft: readonly number[];
  /** Limits this failure used up, with the pause each got (for the email and the audit). */
  readonly paused: readonly (LimitUse & { readonly pause: Pause })[];
  /** What to answer instead of "wrong" when this failure paused anything. */
  readonly refusal: RateLimitedError | SignInLockedError | null;
};

/** An attempt that already counts; say how it went. */
export type Attempt = {
  readonly failed: () => Promise<FailedAttempt>;
  readonly succeeded: () => Promise<void>;
};

const secondsUntil = (end: Date, now: Date) =>
  Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 1000));

const refuseIfPaused = async (store: AttemptStore, clock: Clock, uses: readonly LimitUse[]) => {
  const now = clock.now();
  const pauses = await Promise.all(uses.map((use) => store.pauseOf(use.limit, use.subject)));
  const states = pauses.map((pause) => pauseState(pause, now));
  if (states.some((state) => state.kind === 'untilReset')) throw new SignInLockedError();
  const waits = states.map((state) => (state.kind === 'paused' ? state.seconds : 0));
  if (Math.max(...waits) > 0) throw new RateLimitedError(Math.max(...waits));
};

const pause = async (store: AttemptStore, clock: Clock, use: LimitUse) => {
  const previous = await store.pauseOf(use.limit, use.subject);
  const next = nextPause(use.limit, previous, clock.now());
  await store.savePause(use.limit, use.subject, next);
  return next;
};

/**
 * Counts the attempt against every limit before the secret is checked, in one statement per
 * limit, so parallel attempts can never get more tries than the limit: the ones past it are
 * refused without reaching the check. A right secret gives its attempt back.
 */
export const takeAttempt = async (
  store: AttemptStore,
  clock: Clock,
  uses: readonly [LimitUse, ...LimitUse[]],
): Promise<Attempt> => {
  await refuseIfPaused(store, clock, uses);
  const taken = await Promise.all(
    uses.map(async (use) => ({ ...use, ...(await store.hit(use.limit, use.subject)) })),
  );
  const now = clock.now();
  const over = taken.filter((use) => use.hits > use.limit.limit);
  if (over.length > 0) {
    // Refused before any check, so the limits that still had room keep their tries.
    const counted = taken.filter((use) => use.hits <= use.limit.limit);
    await Promise.all(counted.map((use) => store.refund(use.limit, use.subject, use.windowStart)));
    const ends = over.map((use) => windowOf(now, use.limit.windowSeconds).end);
    throw new RateLimitedError(Math.max(...ends.map((end) => secondsUntil(end, now))));
  }
  return {
    succeeded: async () => {
      await Promise.all(taken.map((use) => store.refund(use.limit, use.subject, use.windowStart)));
    },
    failed: async () => {
      const toPause = taken.filter(
        (use) => use.hits === use.limit.limit && use.limit.pause !== 'none',
      );
      const paused = await Promise.all(
        toPause.map(async (use) => ({
          limit: use.limit,
          subject: use.subject,
          pause: await pause(store, clock, use),
        })),
      );
      const pauses = paused.map((use) => use.pause);
      const longest = Math.max(0, ...pauses.map((next) => secondsUntil(next.lockedUntil, now)));
      const refusal = pauses.some((next) => next.untilReset)
        ? new SignInLockedError()
        : longest > 0
          ? new RateLimitedError(longest)
          : null;
      const triesLeft = taken.map((use) => use.limit.limit - use.hits);
      return { triesLeft, paused, refusal };
    },
  };
};

/** After a password reset the member starts fresh: their pauses and counts are forgotten. */
export const clearAttempts = async (store: AttemptStore, uses: readonly LimitUse[]) => {
  await Promise.all(uses.map((use) => store.clear(use.limit, use.subject)));
};
