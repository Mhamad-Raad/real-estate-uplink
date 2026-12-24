import { describe, expect, it } from 'vitest';
import { privateSamplesOrigin } from './private-samples-origin';

const folder = '/somewhere/outside/the/repo';

describe('privateSamplesOrigin', () => {
  it('is empty in builds, in tests and without the folder', () => {
    expect(privateSamplesOrigin({ NODE_ENV: 'production', UPLINK_PRIVATE_SAMPLES: folder })).toBe(
      '',
    );
    expect(privateSamplesOrigin({ NODE_ENV: 'test', UPLINK_PRIVATE_SAMPLES: folder })).toBe('');
    expect(privateSamplesOrigin({ NODE_ENV: 'development' })).toBe('');
    expect(privateSamplesOrigin({ NODE_ENV: 'development', UPLINK_PRIVATE_SAMPLES: '' })).toBe('');
  });

  it('points at the test tour server on this computer in development', () => {
    const env = { NODE_ENV: 'development', UPLINK_PRIVATE_SAMPLES: folder };
    expect(privateSamplesOrigin(env)).toBe('http://127.0.0.1:8790');
    expect(privateSamplesOrigin({ ...env, TEST_TOUR_PORT: '9100' })).toBe('http://127.0.0.1:9100');
    expect(() => privateSamplesOrigin({ ...env, TEST_TOUR_PORT: 'evil.example.com' })).toThrow();
  });
});
