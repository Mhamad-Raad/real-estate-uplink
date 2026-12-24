import { describe, expect, it } from 'vitest';
import {
  type TestTourRequest,
  answerFor,
  isLocalHost,
  routeFor,
} from '../scripts/test-tour-routes.ts';

const PORT = 8790;
const FOLDERS = { testTour: '/work/.test-tour/', privateSamples: '/samples' };
const PHOTO = '/private/house-1/photos/photo-2.jpg';
const TILE = '/private/house-1/rooms/room-3/tiles/1/4_2.jpg';

const request = (url: string, extra: Partial<TestTourRequest> = {}): TestTourRequest => ({
  method: 'GET',
  url,
  host: `127.0.0.1:${String(PORT)}`,
  origin: undefined,
  ...extra,
});

describe('routeFor', () => {
  it('serves the test tour and the private room images and photos', () => {
    expect(routeFor('/room-1/tiles/0/3_1.jpg', FOLDERS)).toEqual({
      file: '/work/.test-tour/room-1/tiles/0/3_1.jpg',
      root: '/work/.test-tour/',
      isPrivate: false,
    });
    expect(routeFor(PHOTO, FOLDERS)).toEqual({
      file: '/samples/house-1/photos/photo-2.jpg',
      root: '/samples',
      isPrivate: true,
    });
    expect(routeFor(TILE, FOLDERS)?.file).toBe('/samples/house-1/rooms/room-3/tiles/1/4_2.jpg');
    expect(routeFor('/private/house-1/rooms/room-3/base.jpg', FOLDERS)?.isPrivate).toBe(true);
  });

  it('never serves the tour, the facts or the full panoramas', () => {
    for (const file of [
      'tour.json',
      'facts.json',
      'photos/photos.json',
      'rooms/room-1/panorama.jpg',
    ]) {
      expect(routeFor(`/private/house-1/${file}`, FOLDERS)).toBe(undefined);
    }
  });

  it('refuses every way out of the folder', () => {
    for (const url of [
      '/private/house-1/rooms/room-1/%2e%2e/%2e%2e/facts.json',
      '/private/house-1/photos/..%2f..%2ffacts.json',
      '/private/house-1/photos/photo-1.jpg%00.json',
      '/private/house-1/photos/%2e%2e/photos/photo-1.jpg',
      '/private/../house-1/facts.json',
      '/private/house-1/photos/photo-1.jpg/',
      '//etc/passwd',
      '/private/house-1/rooms/room-1/tiles/0/0_0.jpg?x=../../facts.json',
    ]) {
      const route = routeFor(url, FOLDERS);
      if (route !== undefined) expect(route.file.startsWith('/samples/house-1/')).toBe(true);
      if (route !== undefined) expect(route.file).not.toContain('..');
    }
    expect(routeFor('/private/house-1/rooms/room-1/%2e%2e/%2e%2e/facts.json', FOLDERS)).toBe(
      undefined,
    );
    expect(routeFor('/private/house-1/photos/photo-1.jpg%00.json', FOLDERS)).toBe(undefined);
  });

  it('serves nothing private when this computer has no private samples', () => {
    expect(routeFor(PHOTO, { ...FOLDERS, privateSamples: undefined })).toBe(undefined);
  });
});

describe('answerFor', () => {
  it('answers only requests addressed to this computer or the Android emulator', () => {
    expect(isLocalHost('localhost:8790', PORT)).toBe(true);
    expect(isLocalHost('10.0.2.2:8790', PORT)).toBe(true);
    expect(isLocalHost('evil.example.com:8790', PORT)).toBe(false);
    expect(isLocalHost('localhost:8791', PORT)).toBe(false);
    expect(isLocalHost(undefined, PORT)).toBe(false);
    expect(answerFor(request(PHOTO, { host: 'evil.example.com' }), FOLDERS, PORT)).toEqual({
      kind: 'refuse',
      status: 403,
    });
  });

  it('lets local pages and requests with no origin read private files, never caching them', () => {
    for (const origin of [undefined, 'http://localhost:3000', 'http://127.0.0.1:3417']) {
      const answer = answerFor(request(PHOTO, { origin }), FOLDERS, PORT);
      if (answer.kind !== 'file') throw new Error('A local page gets the photo.');
      expect(answer.headers['Cache-Control']).toBe('no-store');
      expect(answer.headers['Access-Control-Allow-Origin']).toBe(origin);
    }
  });

  it('refuses private files to pages from anywhere else', () => {
    for (const origin of [
      'https://evil.example.com',
      'http://localhost.evil.example.com',
      'null',
    ]) {
      expect(answerFor(request(PHOTO, { origin }), FOLDERS, PORT)).toEqual({
        kind: 'refuse',
        status: 403,
      });
    }
  });

  it('keeps the generated test tour open to all and cached for good', () => {
    const answer = answerFor(
      request('/room-1/base.jpg', { origin: 'https://evil.example.com' }),
      FOLDERS,
      PORT,
    );
    if (answer.kind !== 'file') throw new Error('The test tour is served.');
    expect(answer.headers['Access-Control-Allow-Origin']).toBe('*');
    expect(answer.headers['Cache-Control']).toContain('immutable');
  });

  it('answers only GET', () => {
    expect(answerFor(request(PHOTO, { method: 'POST' }), FOLDERS, PORT)).toEqual({
      kind: 'refuse',
      status: 404,
    });
  });
});
