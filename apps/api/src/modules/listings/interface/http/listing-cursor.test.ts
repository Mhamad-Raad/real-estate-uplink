import { describe, expect, it } from 'vitest';
import { memoryLogger } from '../../../../../tests/support/logger.ts';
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
  it('sends sample files to the sample host and the rest to the media origin', () => {
    const { logger } = memoryLogger();
    const url = createMediaUrl('https://media.example.com', logger);
    expect(url('samples/photos/house-1.jpg')).toBe(
      'https://samples.uplink.invalid/photos/house-1.jpg',
    );
    expect(url('listings/abc.jpg')).toBe('https://media.example.com/listings/abc.jpg');
  });

  it('serves no uploaded file without an origin, and says so once', () => {
    const { logger, lines } = memoryLogger();
    const url = createMediaUrl(undefined, logger);
    expect(url('listings/a.jpg')).toBeNull();
    expect(url('listings/b.jpg')).toBeNull();
    expect(url('samples/photos/house-1.jpg')).not.toBeNull();
    expect(lines.filter(({ level }) => level === 'warn')).toHaveLength(1);
  });
});
