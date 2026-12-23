import type { Clock } from '../../../shared/kernel/clock.ts';
import { RateLimitedError } from '../../../shared/kernel/errors.ts';
import { windowOf, type RateLimitRule } from '../../../shared/kernel/rate-limit.ts';
import type { FailureCounter } from './ports.ts';

export type FailureLimit = { readonly rule: RateLimitRule; readonly subject: string };

/** Refuses for as long as the longest of the limits that are reached. */
const refuseWhenReached = (clock: Clock, limits: readonly FailureLimit[], counts: number[]) => {
  const now = clock.now();
  const waits = limits
    .filter((limit, index) => (counts[index] ?? 0) >= limit.rule.limit)
    .map(({ rule }) => windowOf(now, rule.windowSeconds).end.getTime() - now.getTime());
  if (waits.length > 0) {
    throw new RateLimitedError(Math.max(1, Math.ceil(Math.max(...waits) / 1000)));
  }
};

/**
 * Stops an attempt once any of its subjects has had too many failures in the current window.
 * It runs before the password is checked, so a locked account gets the same answer whether the
 * password is right or not.
 */
export const ensureBelowFailureLimits = async (
  failures: FailureCounter,
  clock: Clock,
  limits: readonly FailureLimit[],
): Promise<void> => {
  const counts = await Promise.all(
    limits.map(({ rule, subject }) => failures.count(rule, subject)),
  );
  refuseWhenReached(clock, limits, counts);
};

/**
 * Counts one failure for each subject and returns the tries left on the first limit. When this
 * failure reached a limit, it answers as the next attempt would: refused for a while.
 */
export const recordFailures = async (
  failures: FailureCounter,
  clock: Clock,
  limits: readonly [FailureLimit, ...FailureLimit[]],
): Promise<number> => {
  const counts = await Promise.all(
    limits.map(({ rule, subject }) => failures.record(rule, subject)),
  );
  refuseWhenReached(clock, limits, counts);
  return limits[0].rule.limit - (counts[0] ?? 0);
};
