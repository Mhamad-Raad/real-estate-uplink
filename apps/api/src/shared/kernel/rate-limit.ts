import type { Clock } from './clock.ts';
import { RateLimitedError } from './errors.ts';

/** At most `limit` hits per `windowSeconds` for one subject (install id, address, account). */
export type RateLimitRule = {
  readonly name: string;
  readonly limit: number;
  readonly windowSeconds: number;
};

/** Counts hits per key and window; returns the count including this hit. */
export type RateLimitStore = {
  readonly hit: (key: string, windowStart: Date, windowEnd: Date) => Promise<number>;
};

export const windowOf = (now: Date, windowSeconds: number) => {
  const size = windowSeconds * 1000;
  const start = Math.floor(now.getTime() / size) * size;
  return { start: new Date(start), end: new Date(start + size) };
};

const isWhole = (value: number) => Number.isInteger(value) && value > 0;

export type RateLimiter = (rule: RateLimitRule, subject: string) => Promise<void>;

/** Counts one hit for the subject and throws `RateLimitedError` once it is over the limit. */
export const createRateLimiter =
  (store: RateLimitStore, clock: Clock): RateLimiter =>
  async (rule, subject) => {
    if (!isWhole(rule.limit) || !isWhole(rule.windowSeconds)) {
      throw new Error(`Rate limit rule ${rule.name} needs a whole limit and window above zero`);
    }
    const now = clock.now();
    const { start, end } = windowOf(now, rule.windowSeconds);
    const hits = await store.hit(`${rule.name}:${subject}`, start, end);
    if (hits > rule.limit) {
      throw new RateLimitedError(Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 1000)));
    }
  };
