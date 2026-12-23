import { describe, expect, it } from 'vitest';
import { amountText, parseAmount, parseCount, parseDegrees } from './parse-input';

describe('parse input', () => {
  it('reads counts in any digits and leaves empty text unset', () => {
    expect(parseCount('12')).toBe(12);
    expect(parseCount('١٢')).toBe(12);
    expect(parseCount('۳')).toBe(3);
    expect(parseCount('  ')).toBeUndefined();
    expect(parseCount('2.5')).toBeNaN();
    expect(parseCount('two')).toBeNaN();
  });

  it('reads dollars to cents and dinars as whole numbers, without floats', () => {
    expect(parseAmount('120,000', 'USD')).toBe(12_000_000);
    expect(parseAmount('0.29', 'USD')).toBe(29);
    expect(parseAmount('1.5', 'USD')).toBe(150);
    expect(parseAmount('١٫٥', 'USD')).toBe(150);
    expect(parseAmount('1.555', 'USD')).toBeNaN();
    expect(parseAmount('150000000', 'IQD')).toBe(150_000_000);
    expect(parseAmount('1.5', 'IQD')).toBeNaN();
    expect(parseAmount('', 'USD')).toBeUndefined();
    expect(parseAmount('-5', 'USD')).toBeNaN();
  });

  it('writes amounts back as the text a field starts with', () => {
    expect(amountText(12_000_000, 'USD')).toBe('120000');
    expect(amountText(150, 'USD')).toBe('1.50');
    expect(amountText(5, 'USD')).toBe('0.05');
    expect(amountText(150_000_000, 'IQD')).toBe('150000000');
    expect(amountText(undefined, 'IQD')).toBe('');
    for (const amount of [1, 99, 100, 12_345_678]) {
      expect(parseAmount(amountText(amount, 'USD'), 'USD')).toBe(amount);
    }
  });

  it('reads positions in degrees', () => {
    expect(parseDegrees('35.561300')).toBe(35.5613);
    expect(parseDegrees('-45.1')).toBe(-45.1);
    expect(parseDegrees('35,5')).toBe(35.5);
    expect(parseDegrees('٣٥٫٥')).toBe(35.5);
    expect(parseDegrees('1,234.5')).toBeNaN();
    expect(parseDegrees('abc')).toBeNaN();
  });
});
