import { z } from 'zod';

const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

const origin = z
  .url({ protocol: /^https?$/ })
  .refine((value) => new URL(value).origin === value, 'must be an origin with no path or slash');

const origins = z
  .string()
  .transform((value) => value.split(',').map((item) => item.trim()))
  .pipe(z.array(origin));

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
  // Signs session cookies and encrypts two-factor secrets. Changing it signs everyone out.
  AUTH_SECRET: z.string().min(32),
  // Where the API itself is reached; the auth library needs to know its own address.
  API_ORIGIN: origin.optional(),
  // The staff dashboard: the only page allowed to make cookie-based staff writes, and where the
  // links in password emails point.
  DASHBOARD_ORIGIN: origin.optional(),
  // smtp://127.0.0.1:51025 locally (Mailpit); the provider's smtps:// address on servers.
  SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
  MAIL_FROM: z.string().min(3).max(200).optional(),
});

const LOCAL_DEFAULTS = {
  DASHBOARD_ORIGIN: 'http://localhost:3000',
  SMTP_URL: 'smtp://127.0.0.1:51025',
  MAIL_FROM: 'Uplink <no-reply@uplink.invalid>',
} as const;

const REQUIRED_IN_PRODUCTION = ['API_ORIGIN', 'DASHBOARD_ORIGIN', 'SMTP_URL', 'MAIL_FROM'] as const;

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
    if (env.NODE_ENV === 'production' && env.DASHBOARD_ORIGIN?.startsWith('https://') === false) {
      context.addIssue({
        code: 'custom',
        path: ['DASHBOARD_ORIGIN'],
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
  .transform((env) => ({
    ...env,
    TRUST_PROXY: env.TRUST_PROXY ?? false,
    API_ORIGIN: env.API_ORIGIN ?? `http://${env.HOST}:${String(env.PORT)}`,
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
