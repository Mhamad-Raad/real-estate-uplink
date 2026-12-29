import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import type { RateLimitRule } from '../../../../shared/kernel/rate-limit.ts';
import type { PublicListingGuards } from './public-listing-routes.ts';

/**
 * House reads per client address and minute, one limit each. High, as many phones share one
 * address on mobile networks: they stop a single client from copying or flooding the API.
 */
const perMinute = (name: string): RateLimitRule => ({ name, limit: 600, windowSeconds: 60 });

/** The guards of the public house reads, from what every public read does with its limit. */
export const publicListingGuards = (
  publicRead: (rule: RateLimitRule) => readonly MiddlewareHandler<AppEnv>[],
): PublicListingGuards => ({
  search: publicRead(perMinute('public-listings')),
  mapPins: publicRead(perMinute('public-map-pins')),
  detail: publicRead(perMinute('public-listing')),
  similar: publicRead(perMinute('public-similar')),
});
