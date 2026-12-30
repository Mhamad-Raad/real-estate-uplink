// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { assertMediaConfig, mediaSources } = await import('./media-config');

const SAMPLES = 'https://samples.uplink.invalid';
const PRODUCTION = {
  NODE_ENV: 'production',
  API_PRIVATE_ORIGIN: 'http://api:4000',
  MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
  S3_ENDPOINT: 'https://account.storage.example.com',
};

const setEnv = (env: Readonly<Record<string, string>>) => {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('mediaSources', () => {
  it('on sample data allows the sample host only', () => {
    setEnv({ ...PRODUCTION, API_PRIVATE_ORIGIN: '' });
    expect(mediaSources()).toEqual({ media: [SAMPLES], uploads: [] });
  });

  it('with the API allows its media host and its storage', () => {
    setEnv(PRODUCTION);
    expect(mediaSources()).toEqual({
      media: ['https://media.example.com', SAMPLES],
      uploads: ['https://account.storage.example.com'],
    });
  });

  it('keeps to the bucket when the media address names one', () => {
    setEnv({ ...PRODUCTION, NODE_ENV: 'development', MEDIA_PUBLIC_ORIGIN: '', S3_ENDPOINT: '' });
    expect(mediaSources()).toEqual({
      media: ['http://127.0.0.1:59000/uplink-media-public/', SAMPLES],
      uploads: ['http://127.0.0.1:59000'],
    });
  });

  it('adds the private samples of this computer in development', () => {
    setEnv({ API_PRIVATE_ORIGIN: '', UPLINK_PRIVATE_SAMPLES_ORIGIN: 'http://127.0.0.1:8790' });
    expect(mediaSources().media).toEqual([SAMPLES, 'http://127.0.0.1:8790']);
  });
});

describe('the start-up check', () => {
  it.each(['MEDIA_PUBLIC_ORIGIN', 'S3_ENDPOINT'])(
    'refuses a production server without %s',
    (name) => {
      setEnv({ ...PRODUCTION, [name]: '' });
      expect(assertMediaConfig).toThrow(`${name} is not set`);
    },
  );

  it.each([
    'media.example.com',
    'http://media.example.com',
    'https://*.example.com',
    'https://media.example.com/a; script-src https://evil.example.com',
    'https://media.example.com/a;script-src',
    'https://media.example.com/a,b',
    'https://user:word@media.example.com',
    'https://media.example.com/?a=1',
    'data:text/html,x',
  ])('refuses %s as a media address', (value) => {
    setEnv({ ...PRODUCTION, MEDIA_PUBLIC_ORIGIN: value });
    expect(assertMediaConfig).toThrow('MEDIA_PUBLIC_ORIGIN must be');
  });

  it('asks nothing of a server on sample data', () => {
    setEnv({ ...PRODUCTION, API_PRIVATE_ORIGIN: '', MEDIA_PUBLIC_ORIGIN: '', S3_ENDPOINT: '' });
    expect(assertMediaConfig).not.toThrow();
  });
});
