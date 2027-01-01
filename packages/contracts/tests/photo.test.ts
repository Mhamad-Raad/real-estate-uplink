import { describe, expect, it } from 'vitest';
import { photoSchema, tourSchema } from '../src/index.ts';
import { sampleTour } from './sample-tour.ts';

const isPhotoUrl = (url: string) =>
  photoSchema.safeParse({
    id: '00000000-0000-7000-8000-0000000000b1',
    width: 1200,
    height: 900,
    placeholder: null,
    variants: [{ width: 600, url }],
  }).success;

const isTourUrl = (baseUrl: string) => {
  const tour = sampleTour();
  const [first] = tour.scenes;
  if (!first) throw new Error('The sample has scenes.');
  first.tiles = { ...first.tiles, baseUrl };
  return tourSchema.safeParse(tour).success;
};

describe('photo and tour addresses', () => {
  it.each([
    'https://media.example.com/media/a/600.webp',
    'http://127.0.0.1:59000/uplink-media-public/media/a/600.webp',
    'http://localhost:59000/uplink-media-public/media/a/600.webp',
    'http://10.0.2.2:59000/uplink-media-public/media/a/600.webp',
    'http://192.168.1.20:4100/uplink-media-public/media/a/600.webp',
    'http://10.1.2.3:4100/a.webp',
    'http://172.16.0.9:4100/a.webp',
    'http://172.31.255.255:4100/a.webp',
  ])('may be %s', (url) => {
    expect([isPhotoUrl(url), isTourUrl(url)]).toEqual([true, true]);
  });

  it.each([
    'http://media.example.com/a.webp',
    // Outside the private ranges, not whole addresses, or a name that only starts like one.
    'http://8.8.8.8/a.webp',
    'http://172.15.0.1/a.webp',
    'http://172.32.0.1/a.webp',
    'http://192.169.1.20/a.webp',
    'http://192.168.1/a.webp',
    'http://192.168.1.256/a.webp',
    'http://192.168.1.020/a.webp',
    'http://192.168.1.20.example.com/a.webp',
    'http://169.254.169.254/a.webp',
    'http://127.0.0.1.example.com/a.webp',
    'http://localhost.example.com/a.webp',
    'http://example.com/127.0.0.1/a.webp',
    'http://example.com#@127.0.0.1/a.webp',
    'http://example.com?@localhost/a.webp',
    'http://127.0.0.1@example.com/a.webp',
    'http://localhost:59000@example.com/a.webp',
    'http://user:secret@127.0.0.1:59000/a.webp',
    'https://user:secret@media.example.com/a.webp',
    'http://127.0.0.1\\@example.com/a.webp',
    'http://2130706433/a.webp',
    'http://127.1/a.webp',
    'http://0.0.0.0:59000/a.webp',
    'ftp://127.0.0.1/a.webp',
    'javascript:alert(1)',
    `https://media.example.com/${'a'.repeat(512)}`,
  ])('may not be %s', (url) => {
    expect([isPhotoUrl(url), isTourUrl(url)]).toEqual([false, false]);
  });

  it('on https are a domain for photos', () => {
    expect(isPhotoUrl('https://203.0.113.9/a.webp')).toBe(false);
  });
});
