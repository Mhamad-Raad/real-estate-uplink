import { describe, expect, it } from 'vitest';
import { toLocale, toTheme } from './preferences';

describe('preferences', () => {
  it('starts in Kurdish and dark', () => {
    expect(toLocale(undefined)).toBe('ckb');
    expect(toTheme(undefined)).toBe('dark');
  });

  it('keeps a valid choice', () => {
    expect(toLocale('ar')).toBe('ar');
    expect(toTheme('light')).toBe('light');
  });

  it('ignores anything else', () => {
    expect(toLocale('ku')).toBe('ckb');
    expect(toLocale('<script>')).toBe('ckb');
    expect(toTheme('system')).toBe('dark');
  });
});
