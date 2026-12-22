import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  apiErrorSchema,
  approximatePoint,
  cityIdOf,
  isBelowVersion,
  MAX_AMOUNT,
  moneySchema,
  isExchangeRateStale,
  lineSchema,
  pageRequestSchema,
  pageSchema,
  paragraphSchema,
  phoneSchema,
  pickText,
  toUsdCents,
} from '../src/index.ts';

describe('money', () => {
  it('converts dinars to US cents at the staff rate', () => {
    expect(toUsdCents({ amount: 150_000_000, currency: 'IQD' }, 1_500)).toBe(10_000_000);
    expect(toUsdCents({ amount: 1_000, currency: 'IQD' }, 1_310)).toBe(76);
    expect(toUsdCents({ amount: 12_345, currency: 'USD' }, 1_500)).toBe(12_345);
  });

  it('caps amounts so price maths stays exact', () => {
    expect(moneySchema.safeParse({ amount: MAX_AMOUNT, currency: 'IQD' }).success).toBe(true);
    expect(moneySchema.safeParse({ amount: MAX_AMOUNT + 1, currency: 'IQD' }).success).toBe(false);
    expect(Number.isSafeInteger(MAX_AMOUNT * 360) && Number.isSafeInteger(MAX_AMOUNT * 100)).toBe(
      true,
    );
  });
});

describe('phone numbers', () => {
  it.each(['+9647501234567', '+447700900123'])('accepts %s', (phone) => {
    expect(phoneSchema.safeParse(phone).success).toBe(true);
  });

  it.each(['07501234567', '+964750123456', '+96412345678', '+9647501234567 ', 'not a phone'])(
    'refuses %s',
    (phone) => {
      expect(phoneSchema.safeParse(phone).success).toBe(false);
    },
  );
});

describe('text', () => {
  it('falls back to Kurdish', () => {
    expect(pickText({ ckb: 'سڵاو', en: 'Hello' }, 'en')).toBe('Hello');
    expect(pickText({ ckb: 'سڵاو' }, 'ar')).toBe('سڵاو');
  });

  it('keeps one line to one line', () => {
    const line = lineSchema(40);
    expect(line.parse('  خانووی باخچەدار  ')).toBe('خانووی باخچەدار');
    expect(line.safeParse('one\ntwo').success).toBe(false);
    expect(line.safeParse('one\u2028two').success).toBe(false);
    expect(line.safeParse('price \u202e001').success).toBe(false);
  });

  it('lets a paragraph hold pasted breaks and tabs, not other control characters', () => {
    const paragraph = paragraphSchema(200);
    expect(paragraph.safeParse('Rooms:\n\t3 bedrooms').success).toBe(true);
    expect(paragraph.safeParse('bell \u0007').success).toBe(false);
  });
});

describe('approximate location', () => {
  const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
    const dLat = (a.lat - b.lat) * 111_320;
    const dLng = (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
    return Math.hypot(dLat, dLng);
  };

  it('stays within about 300 m of the real place', () => {
    for (const point of [
      { lat: 35.561234, lng: 45.432987 },
      { lat: 36.191111, lng: 44.009222 },
      { lat: 35.5, lng: 45.4 },
    ]) {
      expect(metres(point, approximatePoint(point))).toBeLessThan(300);
    }
  });

  it('gives neighbours in the same cell the same point', () => {
    const a = approximatePoint({ lat: 35.5612, lng: 45.4329 });
    const b = approximatePoint({ lat: 35.5613, lng: 45.433 });
    expect(a).toEqual(b);
  });
});

describe('areas', () => {
  const area = (
    id: string,
    parentId: string | null,
    kind: 'governorate' | 'city' | 'neighborhood',
  ) => [id, { id, parentId, kind }] as const;
  const areas = new Map([
    area('g', null, 'governorate'),
    area('c', 'g', 'city'),
    area('n', 'c', 'neighborhood'),
    area('loop', 'loop', 'neighborhood'),
  ]);

  it('finds the city above an area', () => {
    expect(cityIdOf('n', areas)).toBe('c');
    expect(cityIdOf('c', areas)).toBe('c');
    expect(cityIdOf('g', areas)).toBeUndefined();
  });

  it('stops on an area that is its own parent', () => {
    expect(cityIdOf('loop', areas)).toBeUndefined();
  });
});

describe('pagination and errors', () => {
  it('limits pages to 50 and defaults to 20', () => {
    expect(pageRequestSchema.parse({}).limit).toBe(20);
    expect(pageRequestSchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(pageSchema(z.string()).safeParse({ items: ['a'], nextCursor: null }).success).toBe(true);
  });

  it('reads the one error format', () => {
    const error = { error: { code: 'VERSION_CONFLICT', message: 'Stale.', requestId: 'r-1' } };
    expect(apiErrorSchema.safeParse(error).success).toBe(true);
    expect(apiErrorSchema.safeParse({ error: { ...error.error, code: 'OOPS' } }).success).toBe(
      false,
    );
  });
});

describe('settings', () => {
  it('compares app versions part by part', () => {
    expect(isBelowVersion('1.9.9', '1.10.0')).toBe(true);
    expect(isBelowVersion('1.10.0', '1.9.9')).toBe(false);
    expect(isBelowVersion('1.2.3', '1.2.3')).toBe(false);
  });

  it('calls the exchange rate stale after 7 days', () => {
    const now = new Date('2026-12-20T00:00:00Z');
    expect(isExchangeRateStale('2026-12-13T00:00:00Z', now)).toBe(false);
    expect(isExchangeRateStale('2026-12-12T23:59:59Z', now)).toBe(true);
  });
});
