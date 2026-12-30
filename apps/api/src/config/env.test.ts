import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENV_NAMES, EnvError, loadEnv } from './env.ts';

const valid = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgres://user:secret-password@127.0.0.1:55432/uplink',
  AUTH_SECRET: 'a-local-secret-of-at-least-32-characters',
};

// Everything production needs besides the setting a test is about.
const PRODUCTION_BASE = {
  DASHBOARD_ORIGIN: 'https://admin.example.com',
  SMTP_URL: 'smtps://user:key@smtp.example.com:465',
  MAIL_FROM: 'Uplink <team@example.com>',
  S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
  S3_REGION: 'auto',
  S3_ACCESS_KEY_ID: 'key-id',
  S3_SECRET_ACCESS_KEY: 'key-secret',
  MEDIA_PUBLIC_BUCKET: 'media-public',
  MEDIA_PRIVATE_BUCKET: 'media-private',
  MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
};

const problemsOf = (source: Record<string, string | undefined>) => {
  try {
    loadEnv(source);
  } catch (error) {
    if (error instanceof EnvError) return error.problems;
    throw error;
  }
  return [];
};

describe('loadEnv', () => {
  it('fills in the defaults', () => {
    expect(loadEnv(valid)).toEqual({
      ...valid,
      PORT: 4000,
      HOST: '127.0.0.1',
      LOG_LEVEL: 'info',
      DATABASE_POOL_MAX: 10,
      CORS_ORIGINS: [],
      TRUST_PROXY: 0,
      DASHBOARD_ORIGIN: 'http://localhost:3000',
      SMTP_URL: 'smtp://127.0.0.1:51025',
      MAIL_FROM: 'Uplink <no-reply@uplink.invalid>',
      RATE_LIMIT_APP_CONFIG_PER_MINUTE: 1200,
      RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: 600,
      RATE_LIMIT_PUBLIC_LISTINGS_PER_MINUTE: 600,
      RATE_LIMIT_PUBLIC_MAP_PINS_PER_MINUTE: 600,
      RATE_LIMIT_PUBLIC_LISTING_PER_MINUTE: 600,
      RATE_LIMIT_PUBLIC_SIMILAR_PER_MINUTE: 600,
      S3_ENDPOINT: 'http://127.0.0.1:59000',
      S3_REGION: 'us-east-1',
      S3_ACCESS_KEY_ID: 'uplink',
      S3_SECRET_ACCESS_KEY: 'uplink-local',
      MEDIA_PUBLIC_BUCKET: 'uplink-media-public',
      MEDIA_PRIVATE_BUCKET: 'uplink-media-private',
      MEDIA_PUBLIC_ORIGIN: 'http://127.0.0.1:59000/uplink-media-public',
    });
  });

  it('refuses a rate limit that is not a whole number above zero', () => {
    for (const value of ['0', '-5', '1.5', 'many']) {
      expect(problemsOf({ ...valid, RATE_LIMIT_APP_CONFIG_PER_MINUTE: value })).toEqual([
        expect.stringContaining('RATE_LIMIT_APP_CONFIG_PER_MINUTE'),
      ]);
    }
  });

  it.each([
    'RATE_LIMIT_APP_CONFIG_PER_MINUTE',
    'RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE',
    'RATE_LIMIT_PUBLIC_LISTINGS_PER_MINUTE',
    'RATE_LIMIT_PUBLIC_MAP_PINS_PER_MINUTE',
    'RATE_LIMIT_PUBLIC_LISTING_PER_MINUTE',
    'RATE_LIMIT_PUBLIC_SIMILAR_PER_MINUTE',
  ])('lets %s be set, and the example file name it', (name) => {
    expect(loadEnv({ ...valid, [name]: '90' })).toMatchObject({ [name]: 90 });
    expect(ENV_NAMES).toContain(name);
  });

  it('needs the auth secret, mail, and the dashboard and media addresses in production', () => {
    const problems = problemsOf({
      NODE_ENV: 'production',
      DATABASE_URL: valid.DATABASE_URL,
      AUTH_SECRET: 'too-short',
      TRUST_PROXY: 'true',
      DASHBOARD_ORIGIN: 'http://admin.example.com',
    });
    expect(problems.map((problem) => problem.split(':')[0])).toEqual([
      'AUTH_SECRET',
      'SMTP_URL',
      'MAIL_FROM',
      'S3_ENDPOINT',
      'S3_REGION',
      'S3_ACCESS_KEY_ID',
      'S3_SECRET_ACCESS_KEY',
      'MEDIA_PUBLIC_BUCKET',
      'MEDIA_PRIVATE_BUCKET',
      'MEDIA_PUBLIC_ORIGIN',
      'DASHBOARD_ORIGIN',
    ]);
  });

  it('reads numbers, flags and origin lists', () => {
    const env = loadEnv({
      ...valid,
      PORT: '8080',
      TRUST_PROXY: 'true',
      CORS_ORIGINS: 'https://admin.example.com, http://localhost:3000',
    });
    expect(env.PORT).toBe(8080);
    expect(env.TRUST_PROXY).toBe(1);
    expect(loadEnv({ ...valid, TRUST_PROXY: '2' }).TRUST_PROXY).toBe(2);
    expect(env.CORS_ORIGINS).toEqual(['https://admin.example.com', 'http://localhost:3000']);
  });

  it('treats empty values as missing', () => {
    expect(loadEnv({ ...valid, PORT: '', CORS_ORIGINS: '' }).PORT).toBe(4000);
    expect(problemsOf({ ...valid, DATABASE_URL: '' })).toEqual([
      expect.stringContaining('DATABASE_URL'),
    ]);
  });

  it('lists every bad name at once', () => {
    const problems = problemsOf({
      NODE_ENV: 'staging',
      PORT: 'eighty',
      DATABASE_URL: 'mysql://localhost/uplink',
      TRUST_PROXY: 'yes',
      CORS_ORIGINS: 'https://admin.example.com/',
    });
    expect(problems.map((problem) => problem.split(':')[0])).toEqual([
      'NODE_ENV',
      'PORT',
      'DATABASE_URL',
      'CORS_ORIGINS.0',
      'TRUST_PROXY',
      'AUTH_SECRET',
    ]);
  });

  it('never repeats a value in its message', () => {
    const error = (() => {
      try {
        return loadEnv({ ...valid, DATABASE_URL: 'secret-password-not-a-url' });
      } catch (caught) {
        return caught;
      }
    })();
    expect(error).toBeInstanceOf(EnvError);
    expect(String(error)).not.toContain('secret-password');
  });

  it('wants https origins in production', () => {
    const production = {
      ...valid,
      ...PRODUCTION_BASE,
      NODE_ENV: 'production',
      TRUST_PROXY: 'true',
    };
    expect(problemsOf({ ...production, CORS_ORIGINS: 'http://admin.example.com' })).toEqual([
      'CORS_ORIGINS: must use https in production',
    ]);
    expect(problemsOf({ ...production, CORS_ORIGINS: 'https://admin.example.com' })).toEqual([]);
  });

  it('wants the proxy setting spelled out in production', () => {
    const production = { ...valid, ...PRODUCTION_BASE, NODE_ENV: 'production' };
    expect(problemsOf(production)).toEqual([
      'TRUST_PROXY: must be set in production (1 behind Caddy)',
    ]);
    expect(loadEnv({ ...production, TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(0);
  });

  it('refuses the owner login in production, and never repeats it', () => {
    const production = { ...valid, ...PRODUCTION_BASE, NODE_ENV: 'production', TRUST_PROXY: '1' };
    const ownerLogin = { DATABASE_MIGRATION_URL: 'postgres://owner:owner-password@db:5432/uplink' };
    expect(problemsOf({ ...production, ...ownerLogin })).toEqual([
      'DATABASE_MIGRATION_URL: must not be set in production: it is the owner login, only for migrations',
    ]);
    // Listed with everything else that is wrong, so one look at the log is enough.
    expect(problemsOf({ ...production, ...ownerLogin, TRUST_PROXY: '' })).toHaveLength(2);
    expect(problemsOf({ ...production, DATABASE_MIGRATION_URL: '' })).toEqual([]);
    // Locally one `.env` file holds both logins.
    expect(problemsOf({ ...valid, ...ownerLogin })).toEqual([]);
  });

  it('checks the media storage settings', () => {
    expect(problemsOf({ ...valid, MEDIA_PUBLIC_BUCKET: 'Media_Public' })).toEqual([
      'MEDIA_PUBLIC_BUCKET: must be a bucket name',
    ]);
    expect(problemsOf({ ...valid, MEDIA_PUBLIC_ORIGIN: 'https://media.example.com/' })).toEqual([
      'MEDIA_PUBLIC_ORIGIN: must not end with a slash',
    ]);
    expect(loadEnv({ ...valid, ...PRODUCTION_BASE }).MEDIA_PUBLIC_ORIGIN).toBe(
      'https://media.example.com',
    );
    const production = { ...valid, ...PRODUCTION_BASE, NODE_ENV: 'production', TRUST_PROXY: '1' };
    // This computer too: only the contracts let its plain http through, for local work.
    for (const host of ['media.example.com', '127.0.0.1:59000/media', 'localhost:59000']) {
      expect(problemsOf({ ...production, MEDIA_PUBLIC_ORIGIN: `http://${host}` })).toEqual([
        'MEDIA_PUBLIC_ORIGIN: must use https in production',
      ]);
    }
    expect(problemsOf({ ...production, S3_ENDPOINT: 'http://storage.example.com' })).toEqual([
      'S3_ENDPOINT: must use https in production',
    ]);
  });

  it('never lets private files share the public bucket', () => {
    expect(problemsOf({ ...valid, MEDIA_PRIVATE_BUCKET: 'uplink-media-public' })).toEqual([
      'MEDIA_PRIVATE_BUCKET: must not be the public bucket',
    ]);
  });

  it('wants a random auth secret, not a long phrase', () => {
    const secretProblem = (AUTH_SECRET: string) =>
      problemsOf({ ...valid, AUTH_SECRET }).some((problem) => problem.startsWith('AUTH_SECRET'));
    expect(secretProblem('a'.repeat(64))).toBe(true);
    expect(secretProblem('abababababababababababababababab')).toBe(true);
    expect(secretProblem('Q2hH7vW9pL0sXk3mN8rT1bYc4dF6gJzE+aU5iO/wRqs=')).toBe(false);
  });
});

describe('.env.example', () => {
  const lines = readFileSync(new URL('../../../../.env.example', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'));

  it('lists every setting of the API and the migration login', () => {
    const names = lines.map((line) => line.split('=')[0]);
    expect(names).toEqual(expect.arrayContaining([...ENV_NAMES, 'DATABASE_MIGRATION_URL']));
    expect(new Set(names).size).toBe(names.length);
  });

  it('holds names only, never a value', () => {
    expect(lines.filter((line) => !/^[A-Z][A-Z0-9_]*=$/.test(line))).toEqual([]);
  });
});
