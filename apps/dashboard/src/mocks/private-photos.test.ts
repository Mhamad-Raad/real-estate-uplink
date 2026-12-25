import { afterEach, describe, expect, it } from 'vitest';
import { privatePhotoUrl } from './private-photos';

const PHOTO = 'https://samples.uplink.invalid/private/house-1/photos/photo-2.jpg';

afterEach(() => {
  delete process.env.UPLINK_PRIVATE_SAMPLES_ORIGIN;
});

describe('privatePhotoUrl', () => {
  it('points a private photo at the local test tour server in development', () => {
    process.env.UPLINK_PRIVATE_SAMPLES_ORIGIN = 'http://127.0.0.1:8790';
    expect(privatePhotoUrl(PHOTO)).toBe('http://127.0.0.1:8790/private/house-1/photos/photo-2.jpg');
  });

  it('maps nothing in builds, where the origin is empty, and nothing that is not private', () => {
    expect(privatePhotoUrl(PHOTO)).toBe(undefined);
    process.env.UPLINK_PRIVATE_SAMPLES_ORIGIN = 'http://127.0.0.1:8790';
    expect(privatePhotoUrl('https://samples.uplink.invalid/photos/house-1.jpg')).toBe(undefined);
  });
});
