import { z } from 'zod';

// How many proxies of ours stand in front of the API: 0 (none), 1 (Caddy), 2 (Cloudflare and
// Caddy, if Caddy does not already set the address from CF-Connecting-IP). `true` means 1. The
// dashboard, which passes the staff routes on, is not counted: it forwards X-Forwarded-For as
// Caddy wrote it, so both ways in carry the same chain.
const proxyHops = z
  .string()
  .regex(/^(true|false|[0-3])$/, 'must be true, false or 0 to 3')
  .transform((value) => (value === 'true' ? 1 : value === 'false' ? 0 : Number(value)));

/**
 * A rough check that the secret is random and not a phrase: its Shannon entropy over all its
 * characters must reach 128 bits (`openssl rand -base64 48` gives about 280).
 */
const hasEntropy = (value: string) => {
  const counts = new Map<string, number>();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  let bitsPerChar = 0;
  for (const count of counts.values()) {
    const share = count / value.length;
    bitsPerChar -= share * Math.log2(share);
  }
  return bitsPerChar * value.length >= 128;
};

const origin = z
  .url({ protocol: /^https?$/ })
  .refine((value) => new URL(value).origin === value, 'must be an origin with no path or slash');

const origins = z
  .string()
  .transform((value) => value.split(',').map((item) => item.trim()))
  .pipe(z.array(origin));

const perMinute = z.coerce.number().int().min(1).max(1_000_000);

const envShape = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  HOST: z.string().min(1).default('127.0.0.1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  CORS_ORIGINS: origins.default([]),
  // Behind our proxies the client address comes from X-Forwarded-For, as many entries from the
  // end as there are proxies. Production must say how many: guessing wrong either puts every
  // client in one rate limit bucket or lets clients fake their address.
  TRUST_PROXY: proxyHops.optional(),
  // The keys for staff sign-in are derived from it: session cookies, the encrypted app secrets
  // and the backup code hashes. Changing it signs everyone out, and every member must set up
  // two-factor again and gets new backup codes. Make it with `openssl rand -base64 48`.
  AUTH_SECRET: z
    .string()
    .refine(
      (value) => value.length >= 32 && hasEntropy(value),
      'must be at least 32 random characters (openssl rand -base64 48), not a phrase',
    ),
  // The staff dashboard as browsers reach it (https://admin.<domain>). It serves the staff API
  // under its own host (`/v1/staff/*`, passed on to this API), so it is also where staff sign-in
  // lives: the only origin allowed to make cookie-based staff writes, the address the session
  // cookie belongs to, and where the links in password emails point.
  DASHBOARD_ORIGIN: origin.optional(),
  // Where the public media bucket is read (house photos, panoramas): photo URLs are this plus the
  // file's storage key. Without it, only the seeded sample photos are shown.
  MEDIA_PUBLIC_ORIGIN: origin.optional(),
  // smtp://127.0.0.1:51025 locally (Mailpit); the provider's smtps:// address on servers.
  SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
  MAIL_FROM: z.string().min(3).max(200).optional(),
  // Public reads per client address and minute. Many phones share one address on mobile
  // networks, so the limits are high; they stop a single client flooding the API.
  RATE_LIMIT_APP_CONFIG_PER_MINUTE: perMinute.default(1200),
  RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: perMinute.default(600),
});

const LOCAL_DEFAULTS = {
  DASHBOARD_ORIGIN: 'http://localhost:3000',
  SMTP_URL: 'smtp://127.0.0.1:51025',
  MAIL_FROM: 'Uplink <no-reply@uplink.invalid>',
} as const;

const REQUIRED_IN_PRODUCTION = [
  'DASHBOARD_ORIGIN',
  'MEDIA_PUBLIC_ORIGIN',
  'SMTP_URL',
  'MAIL_FROM',
] as const;

/** Every setting the API reads; `.env.example` lists them all (a test checks it). */
export const ENV_NAMES = Object.keys(envShape.shape);

export const envSchema = envShape
  .superRefine((env, context) => {
    const insecure = env.CORS_ORIGINS.filter((value) => !value.startsWith('https://'));
    if (env.NODE_ENV === 'production' && insecure.length > 0) {
      context.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'must use https in production',
      });
    }
    for (const name of REQUIRED_IN_PRODUCTION) {
      if (env.NODE_ENV === 'production' && env[name] === undefined) {
        context.addIssue({ code: 'custom', path: [name], message: 'must be set in production' });
      }
    }
    for (const name of ['DASHBOARD_ORIGIN', 'MEDIA_PUBLIC_ORIGIN'] as const) {
      if (env.NODE_ENV === 'production' && env[name]?.startsWith('https://') === false) {
        context.addIssue({ code: 'custom', path: [name], message: 'must use https in production' });
      }
    }
    if (env.NODE_ENV === 'production' && env.TRUST_PROXY === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['TRUST_PROXY'],
        message: 'must be set in production (1 behind Caddy)',
      });
    }
  })
  .transform((env) => ({
    ...env,
    TRUST_PROXY: env.TRUST_PROXY ?? 0,
    DASHBOARD_ORIGIN: env.DASHBOARD_ORIGIN ?? LOCAL_DEFAULTS.DASHBOARD_ORIGIN,
    SMTP_URL: env.SMTP_URL ?? LOCAL_DEFAULTS.SMTP_URL,
    MAIL_FROM: env.MAIL_FROM ?? LOCAL_DEFAULTS.MAIL_FROM,
  }));

export type Env = z.infer<typeof envSchema>;

/** Thrown when the environment is missing or has a bad value. Lists names, never values. */
export class EnvError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(`Bad environment:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
    this.name = 'EnvError';
    this.problems = problems;
  }
}

/** Parses the environment once at startup. Empty values count as missing. */
export const loadEnv = (source: Readonly<Record<string, string | undefined>>): Env => {
  const present = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  const result = envSchema.safeParse(present);
  if (result.success) return result.data;
  throw new EnvError(
    result.error.issues.map(
      (issue) => `${issue.path.join('.') || 'environment'}: ${issue.message}`,
    ),
  );
};
