import { describe, expect, it } from 'vitest';
import { codeOf } from './convert-form';

describe('codeOf', () => {
  it('reads a house code however it is typed', () => {
    expect(codeOf('UPL-0012')).toBe('UPL-0012');
    expect(codeOf(' upl 12 ')).toBe('UPL-0012');
    expect(codeOf('12')).toBe('UPL-0012');
    expect(codeOf('UPL-٠٠١٢')).toBe('UPL-0012');
    expect(codeOf('UPL-123456')).toBe('UPL-123456');
  });

  it('refuses what cannot be a code', () => {
    expect(codeOf('')).toBeUndefined();
    expect(codeOf('SUB-0001')).toBeUndefined();
    expect(codeOf('UPL-1234567')).toBeUndefined();
    expect(codeOf('UPL-12a')).toBeUndefined();
  });
});
