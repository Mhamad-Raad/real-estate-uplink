import {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
  PHASE_PRODUCTION_SERVER,
  PHASE_TEST,
} from 'next/constants';
import { afterEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../../next.config';
import { privateSamplesOrigin } from './private-samples-origin';

const folder = '/somewhere/outside/the/repo';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('privateSamplesOrigin', () => {
  it('is empty in builds, production servers and tests, even with the folder set', () => {
    for (const phase of [PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER, PHASE_TEST]) {
      const env = { NODE_ENV: 'development', UPLINK_PRIVATE_SAMPLES: folder };
      expect(privateSamplesOrigin(env, phase)).toBe('');
    }
  });

  it('is empty in next dev without the folder', () => {
    expect(privateSamplesOrigin({}, PHASE_DEVELOPMENT_SERVER)).toBe('');
    expect(privateSamplesOrigin({ UPLINK_PRIVATE_SAMPLES: '' }, PHASE_DEVELOPMENT_SERVER)).toBe('');
  });

  it('points at the test tour server on this computer in next dev', () => {
    const env = { UPLINK_PRIVATE_SAMPLES: folder };
    expect(privateSamplesOrigin(env, PHASE_DEVELOPMENT_SERVER)).toBe('http://127.0.0.1:8790');
    expect(privateSamplesOrigin({ ...env, TEST_TOUR_PORT: '9100' }, PHASE_DEVELOPMENT_SERVER)).toBe(
      'http://127.0.0.1:9100',
    );
    expect(() =>
      privateSamplesOrigin(
        { ...env, TEST_TOUR_PORT: 'evil.example.com' },
        PHASE_DEVELOPMENT_SERVER,
      ),
    ).toThrow();
  });
});

describe('next.config', () => {
  it('bakes an empty origin into a build and leaves it out of the CSP, even with the folder set', async () => {
    vi.stubEnv('UPLINK_PRIVATE_SAMPLES', folder);
    vi.stubEnv('TEST_TOUR_PORT', undefined);
    const config = nextConfig(PHASE_PRODUCTION_BUILD);
    expect(config.env).toEqual({ UPLINK_PRIVATE_SAMPLES_ORIGIN: '' });
    const [rule] = (await config.headers?.()) ?? [];
    expect(JSON.stringify(rule)).not.toContain('127.0.0.1');
    expect(nextConfig(PHASE_DEVELOPMENT_SERVER).env).toEqual({
      UPLINK_PRIVATE_SAMPLES_ORIGIN: 'http://127.0.0.1:8790',
    });
  });
});
