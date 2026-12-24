import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENV_NAMES, EnvError, loadEnv } from './env.ts';

const valid = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgres://user:secret-password@127.0.0.1:55432/uplink',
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
      TRUST_PROXY: false,
      RATE_LIMIT_APP_CONFIG_PER_MINUTE: 1200,
      RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: 600,
    });
  });

  it('refuses a rate limit that is not a whole number above zero', () => {
    for (const value of ['0', '-5', '1.5', 'many']) {
      expect(problemsOf({ ...valid, RATE_LIMIT_APP_CONFIG_PER_MINUTE: value })).toEqual([
        expect.stringContaining('RATE_LIMIT_APP_CONFIG_PER_MINUTE'),
      ]);
    }
    expect(loadEnv({ ...valid, RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: '90' })).toMatchObject({
      RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: 90,
    });
  });

  it('reads numbers, flags and origin lists', () => {
    const env = loadEnv({
      ...valid,
      PORT: '8080',
      TRUST_PROXY: 'true',
      CORS_ORIGINS: 'https://admin.example.com, http://localhost:3000',
    });
    expect(env.PORT).toBe(8080);
    expect(env.TRUST_PROXY).toBe(true);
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
    const production = { ...valid, NODE_ENV: 'production', TRUST_PROXY: 'true' };
    expect(problemsOf({ ...production, CORS_ORIGINS: 'http://admin.example.com' })).toEqual([
      'CORS_ORIGINS: must use https in production',
    ]);
    expect(problemsOf({ ...production, CORS_ORIGINS: 'https://admin.example.com' })).toEqual([]);
  });

  it('wants the proxy setting spelled out in production', () => {
    const production = { ...valid, NODE_ENV: 'production' };
    expect(problemsOf(production)).toEqual([
      'TRUST_PROXY: must be set in production (true behind Caddy)',
    ]);
    expect(loadEnv({ ...production, TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(false);
  });
});

describe('.env.example', () => {
  const lines = readFileSync(new URL('../../../../.env.example', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'));

  it('lists every setting of the API and the migration login', () => {
    const names = lines.map((line) => line.split('=')[0]);
    expect(names).toEqual(expect.arrayContaining([...ENV_NAMES, 'DATABASE_MIGRATION_URL']));
  });

  it('holds names only, never a value', () => {
    expect(lines.filter((line) => !/^[A-Z][A-Z0-9_]*=$/.test(line))).toEqual([]);
  });
});
