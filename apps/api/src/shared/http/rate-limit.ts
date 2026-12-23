import type { Context, MiddlewareHandler } from 'hono';
import { addressSubject } from '../kernel/address-subject.ts';
import type { RateLimiter, RateLimitRule } from '../kernel/rate-limit.ts';
import type { AppEnv } from './app-env.ts';

/**
 * Limits a route per subject, for example per install id or per client address. Requests whose
 * subject is unknown share one bucket, so they cannot get around the limit.
 */
export const rateLimit =
  (
    limiter: RateLimiter,
    rule: RateLimitRule,
    subjectOf: (c: Context<AppEnv>) => string | null,
  ): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    await limiter(rule, subjectOf(c) ?? 'unknown');
    await next();
  };

/** The client's address as the subject (IPv6 per /64). */
export const byClientIp = (c: Context<AppEnv>) =>
  c.var.clientIp === null ? null : addressSubject(c.var.clientIp);

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The same limit for writes only: reads (a session check on every page) are not counted. */
export const rateLimitWrites =
  (
    limiter: RateLimiter,
    rule: RateLimitRule,
    subjectOf: (c: Context<AppEnv>) => string | null,
  ): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    if (!READS.has(c.req.method)) await limiter(rule, subjectOf(c) ?? 'unknown');
    await next();
  };
