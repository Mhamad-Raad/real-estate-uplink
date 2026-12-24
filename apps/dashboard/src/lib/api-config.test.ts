// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { apiMode, apiPrivateOrigin, assertApiConfig } = await import('./api-config');

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('API_PRIVATE_ORIGIN', () => {
  it('unset means sample data', () => {
    vi.stubEnv('API_PRIVATE_ORIGIN', '');
    expect(apiPrivateOrigin()).toBeUndefined();
    expect(apiMode()).toBe('sample');
  });

  it('an origin means the API', () => {
    vi.stubEnv('API_PRIVATE_ORIGIN', 'http://api:4000/');
    expect(apiPrivateOrigin()).toBe('http://api:4000');
    expect(apiMode()).toBe('api');
  });

  it('refuses anything that is not an origin', () => {
    for (const value of ['api:4000', 'http://api:4000/v1', 'ftp://api', 'http://u:p@api']) {
      vi.stubEnv('API_PRIVATE_ORIGIN', value);
      expect(() => apiPrivateOrigin(), value).toThrow('must be an origin');
    }
  });
});

describe('the start-up check', () => {
  const start = (env: {
    NODE_ENV: string;
    API_PRIVATE_ORIGIN: string;
    DASHBOARD_SAMPLE_DATA: string;
  }) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    return assertApiConfig;
  };

  it('refuses a production server without the API', () => {
    const run = start({
      NODE_ENV: 'production',
      API_PRIVATE_ORIGIN: '',
      DASHBOARD_SAMPLE_DATA: '',
    });
    expect(run).toThrow('API_PRIVATE_ORIGIN is not set');
  });

  it('lets a production server run on samples only when asked to', () => {
    const run = start({
      NODE_ENV: 'production',
      API_PRIVATE_ORIGIN: '',
      DASHBOARD_SAMPLE_DATA: '1',
    });
    expect(run).not.toThrow();
  });

  it('lets a production server with the API run', () => {
    const env = { NODE_ENV: 'production', API_PRIVATE_ORIGIN: 'http://api:4000' };
    expect(start({ ...env, DASHBOARD_SAMPLE_DATA: '' })).not.toThrow();
  });

  it('lets development run on samples', () => {
    const run = start({
      NODE_ENV: 'development',
      API_PRIVATE_ORIGIN: '',
      DASHBOARD_SAMPLE_DATA: '',
    });
    expect(run).not.toThrow();
  });

  it('refuses a malformed origin, even with samples asked for', () => {
    const env = { NODE_ENV: 'production', DASHBOARD_SAMPLE_DATA: '1' };
    expect(start({ ...env, API_PRIVATE_ORIGIN: 'api:4000' })).toThrow('must be an origin');
  });
});
