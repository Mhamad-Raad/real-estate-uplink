import { describe, expect, it } from 'vitest';
import { createMediaUrl } from '../../../../shared/http/media-url.ts';
import { decodeCursor, encodeCursor, InvalidCursorError } from './listing-cursor.ts';

const ID = '00000000-0000-7000-8000-000000000101';

describe('listing cursors', () => {
  it('round-trips a position within its own list', () => {
    const cursor = encodeCursor('listings:price:asc', { key: 1_798_000_000_000_000, id: ID });
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor('listings:price:asc', cursor)).toEqual({
      key: 1_798_000_000_000_000,
      id: ID,
    });
    expect(decodeCursor('listings:price:asc', undefined)).toBeNull();
  });

  it.each([
    ['another list', encodeCursor('listings:code:asc', { key: 1, id: ID })],
    ['not JSON', Buffer.from('nope').toString('base64url')],
    ['the wrong shape', Buffer.from('{"list":"prices","key":"1"}').toString('base64url')],
    ['a fraction', Buffer.from(`{"list":"prices","key":1.5,"id":"${ID}"}`).toString('base64url')],
  ])('refuses %s', (_, cursor) => {
    expect(() => decodeCursor('prices', cursor)).toThrow(InvalidCursorError);
  });
});

describe('media URLs', () => {
  it('sends sample files to the sample host and needs an origin for the rest', () => {
    const none = createMediaUrl(null);
    expect(none('samples/photos/house-1.jpg')).toBe(
      'https://samples.uplink.invalid/photos/house-1.jpg',
    );
    expect(() => none('listings/abc.jpg')).toThrow();
    expect(createMediaUrl('https://media.example.com')('listings/abc.jpg')).toBe(
      'https://media.example.com/listings/abc.jpg',
    );
  });
});
