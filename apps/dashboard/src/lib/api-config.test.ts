// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { apiMode, apiPrivateOrigin } = await import('./api-config');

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
