import { phoneSchema } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import {
  directionOf,
  formatPhone,
  isLocale,
  isolateLtr,
  matchLocale,
  normalizePhone,
  normalizeSearchText,
  removeDirectionMarks,
  toLatinDigits,
} from '../src/index.ts';

describe('locales', () => {
  it.each([
    [['ckb-IQ'], 'ckb'],
    [['ku'], 'ckb'],
    [['fr-FR', 'ar-IQ', 'en-US'], 'ar'],
    [['EN_us'], 'en'],
    [['fr'], 'ckb'],
    [[], 'ckb'],
  ])('matches %j to %s', (tags, locale) => {
    expect(matchLocale(tags)).toBe(locale);
  });

  it('never accepts "ku" as a locale', () => {
    expect(isLocale('ku')).toBe(false);
  });

  it('knows the direction', () => {
    expect([directionOf('ckb'), directionOf('ar'), directionOf('en')]).toEqual([
      'rtl',
      'rtl',
      'ltr',
    ]);
  });
});

describe('phone numbers', () => {
  it.each([
    '07501234567',
    '7501234567',
    '0750 123 4567',
    '0750-123-4567',
    '(0750) 123.4567',
    '٠٧٥٠١٢٣٤٥٦٧',
    '۰۷۵۰۱۲۳۴۵۶۷',
    '+964 750 123 4567',
    '+964 0750 123 4567',
    '9647501234567',
    '00964 750 123 4567',
    '\u200e+964 750 123 4567\u200f',
  ])('reads %s', (input) => {
    expect(normalizePhone(input)).toBe('+9647501234567');
  });

  it.each([
    ['+44 7911 123456', '+447911123456'],
    ['0046 70 123 45 67', '+46701234567'],
  ])('reads the foreign number %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(['', 'abc', '0750123', '075012345678', '+964 1 234 5678', '12345678', '0750abc1234567'])(
    'rejects "%s"',
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );

  it.each(['0750 123 4567', '+44 7911 123456', '0046 70 123 45 67'])(
    'writes %s the way the contracts accept',
    (input) => {
      expect(phoneSchema.safeParse(normalizePhone(input)).success).toBe(true);
    },
  );

  it('shows a number in groups', () => {
    expect(formatPhone('+9647501234567')).toBe(isolateLtr('+964 750 123 4567'));
    expect(formatPhone('+447911123456')).toBe(isolateLtr('+447911123456'));
  });
});

describe('search text', () => {
  it.each([
    ['سلێماني', 'سلێمانی'],
    ['كوردستان', 'کوردستان'],
    ['گەڕەك', 'گهرهک'],
    ['ئازادی', 'ازادي'],
    ['أربيل', 'اربیل'],
    ['شقة', 'شقه'],
    ['بەختیاری', 'به\u200cختیاری'],
    ['ڕاپەڕین', 'راپه\u200cرین'],
    ['خانوو', 'خانو'],
    ['شَارِع', 'شارع'],
    ['گوڵان ٤٠', 'گولان 40'],
    ['UPL-0123', 'upl 0123'],
    ['  Bakhtiary,  St. ', 'bakhtiary st'],
    ['ﺳﻠﺎﻡ', 'سلام'],
  ])('treats "%s" and "%s" as the same', (a, b) => {
    expect(normalizeSearchText(a)).toBe(normalizeSearchText(b));
    expect(normalizeSearchText(a)).not.toBe('');
  });

  it('keeps different words apart', () => {
    expect(normalizeSearchText('سلێمانی')).not.toBe(normalizeSearchText('هەولێر'));
  });

  it('does not change text that is already normalized', () => {
    const once = normalizeSearchText('گەڕەکی ئازادی، سلێمانی ٢٠٢٦');
    expect(normalizeSearchText(once)).toBe(once);
  });

  it('returns nothing for punctuation', () => {
    expect(normalizeSearchText(' ،؟!٪ ')).toBe('');
  });
});

it('converts digits only', () => {
  expect(toLatinDigits('٢٠٢٦ و ۱۲ and 7')).toBe('2026 و 12 and 7');
});

describe('removeDirectionMarks', () => {
  it('drops pasted direction marks and keeps joiners', () => {
    expect(removeDirectionMarks('\u202bهەمە کەریم\u202c')).toBe('هەمە کەریم');
    expect(removeDirectionMarks('\u200f120,000\u200e\ufeff')).toBe('120,000');
    expect(removeDirectionMarks('\u2066SUB-0001\u2069')).toBe('SUB-0001');
    expect(removeDirectionMarks('می\u200cخواهم')).toBe('می\u200cخواهم');
  });
});
