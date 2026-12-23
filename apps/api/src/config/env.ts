import { z } from 'zod';

const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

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
  // Behind our proxy (Caddy) the client address comes from X-Forwarded-For. Production must say
  // which it is: guessing wrong either puts every client in one rate limit bucket or lets
  // clients fake their address.
  TRUST_PROXY: flag.optional(),
  // Public reads per client address and minute. Many phones share one address on mobile
  // networks, so the limits are high; they stop a single client flooding the API.
  RATE_LIMIT_APP_CONFIG_PER_MINUTE: perMinute.default(1200),
  RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: perMinute.default(600),
});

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
    if (env.NODE_ENV === 'production' && env.TRUST_PROXY === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['TRUST_PROXY'],
        message: 'must be set in production (true behind Caddy)',
      });
    }
  })
  .transform((env) => ({ ...env, TRUST_PROXY: env.TRUST_PROXY ?? false }));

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
