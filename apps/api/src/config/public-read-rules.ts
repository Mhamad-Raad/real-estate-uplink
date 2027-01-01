import type { RateLimitRule } from '../shared/kernel/rate-limit.ts';
import type { Env } from './env.ts';

export type PublicReadLimits = Pick<
  Env,
  | 'RATE_LIMIT_APP_CONFIG_PER_MINUTE'
  | 'RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE'
  | 'RATE_LIMIT_PUBLIC_LISTINGS_PER_MINUTE'
  | 'RATE_LIMIT_PUBLIC_MAP_PINS_PER_MINUTE'
  | 'RATE_LIMIT_PUBLIC_LISTING_PER_MINUTE'
  | 'RATE_LIMIT_PUBLIC_SIMILAR_PER_MINUTE'
>;

const perMinute = (name: string, limit: number): RateLimitRule => ({
  name,
  limit,
  windowSeconds: 60,
});

/** One limit per public read, so a flood of one cannot use up the other's. */
export const publicReadRules = (env: PublicReadLimits) => ({
  appConfig: perMinute('public-app-config', env.RATE_LIMIT_APP_CONFIG_PER_MINUTE),
  areas: perMinute('public-areas', env.RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE),
  search: perMinute('public-listings', env.RATE_LIMIT_PUBLIC_LISTINGS_PER_MINUTE),
  mapPins: perMinute('public-map-pins', env.RATE_LIMIT_PUBLIC_MAP_PINS_PER_MINUTE),
  detail: perMinute('public-listing', env.RATE_LIMIT_PUBLIC_LISTING_PER_MINUTE),
  // The tour is opened from the house page, so it takes as many reads as that page.
  tour: perMinute('public-tour', env.RATE_LIMIT_PUBLIC_LISTING_PER_MINUTE),
  similar: perMinute('public-similar', env.RATE_LIMIT_PUBLIC_SIMILAR_PER_MINUTE),
});
