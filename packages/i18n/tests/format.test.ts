import { describe, expect, it } from 'vitest';
import {
  LOCALES,
  formatArea,
  formatDate,
  formatDateTime,
  formatMoney,
  formatMoneyShort,
  formatNumber,
  isolate,
  isolateLtr,
} from '../src/index.ts';

const usd = (amount: number) => ({ amount, currency: 'USD' }) as const;
const iqd = (amount: number) => ({ amount, currency: 'IQD' }) as const;

describe('money', () => {
  it.each(LOCALES)('shows dollars the same way in %s', (locale) => {
    expect(formatMoney(usd(12_000_000), locale)).toBe(isolateLtr('$120,000'));
    expect(formatMoney(usd(80_050), locale)).toBe(isolateLtr('$800.50'));
    expect(formatMoney(usd(0), locale)).toBe(isolateLtr('$0'));
    expect(formatMoney(usd(-5_000), locale)).toBe(isolateLtr('-$50'));
  });

  it('names dinars in each language', () => {
    expect(formatMoney(iqd(150_000_000), 'ckb')).toBe(isolate('150,000,000 دینار'));
    expect(formatMoney(iqd(150_000_000), 'ar')).toBe(isolate('150,000,000 دينار'));
    expect(formatMoney(iqd(150_000_000), 'en')).toBe(isolate('150,000,000 IQD'));
  });

  it.each([
    [95_000, '$950'],
    [12_000_000, '$120k'],
    [12_550_000, '$125.5k'],
    [99_999_900, '$1M'],
    [125_000_000, '$1.3M'],
  ])('shortens %i cents to %s', (amount, text) => {
    expect(formatMoneyShort(usd(amount), 'en')).toBe(isolateLtr(text));
  });

  it('shortens dinars', () => {
    expect(formatMoneyShort(iqd(150_000_000), 'en')).toBe(isolate('150M IQD'));
  });

  it.each([
    ['ckb', 'دینار'],
    ['ar', 'دينار'],
    ['en', 'IQD'],
  ] as const)('shortens billions of dinars in %s', (locale, dinar) => {
    expect(formatMoneyShort(iqd(999_949_999), locale)).toBe(isolate(`999.9M ${dinar}`));
    expect(formatMoneyShort(iqd(999_950_000), locale)).toBe(isolate(`1B ${dinar}`));
    expect(formatMoneyShort(iqd(1_500_000_000), locale)).toBe(isolate(`1.5B ${dinar}`));
    expect(formatMoneyShort(iqd(12_250_000_000), locale)).toBe(isolate(`12.3B ${dinar}`));
  });
});

describe('numbers, areas and dates', () => {
  it('groups digits', () => {
    expect(formatNumber(1_234_567.5)).toBe('1,234,567.5');
  });

  it('adds the area unit', () => {
    expect(formatArea(200, 'ckb')).toBe(isolate('200 م²'));
    expect(formatArea(1_250, 'en')).toBe(isolate('1,250 m²'));
  });

  it('writes dates in the order of each language', () => {
    const date = new Date('2026-12-20T09:00:00Z');
    expect(formatDate(date, 'ckb')).toBe('20ی کانوونی یەکەمی 2026');
    expect(formatDate(date, 'ar')).toBe('20 كانون الأول 2026');
    expect(formatDate(date, 'en')).toBe('20 December 2026');
  });

  it('uses the day in Iraq, not in UTC', () => {
    expect(formatDate(new Date('2026-12-31T21:30:00Z'), 'en')).toBe('1 January 2027');
  });
});

describe('formatDateTime', () => {
  it('adds the 24-hour time in Iraq, in Latin digits', () => {
    const date = new Date('2026-12-20T11:05:00Z');
    expect(formatDateTime(date, 'en')).toBe('20 December 2026, \u206814:05\u2069');
    expect(formatDateTime(date, 'ar')).toBe('20 كانون الأول 2026، \u206814:05\u2069');
  });

  it('keeps Latin digits and the isolated time in ckb', () => {
    const text = formatDateTime(new Date('2026-12-20T11:05:00Z'), 'ckb');
    expect(text).toContain('2026');
    expect(text).toContain('\u206814:05\u2069');
    expect(text).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9]/);
  });
});
