import type { StaffMedia } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { UplinkApiError } from '../src/index.ts';
import { createPauses } from '../src/react/media-pauses.ts';

const file = (id: string, status: StaffMedia['status']) => ({ id, status });
const at = (seconds: number) => seconds * 1000;
const read = (...data: ReturnType<typeof file>[]) => ({ data, error: null });

describe('how often the files of a house are read again', () => {
  it('looks soon while a file is checked, seldom while one is sent, and else never', () => {
    const pauseFor = createPauses();
    expect(pauseFor(read(file('a', 'processing')), 0)).toBe(3000);
    expect(pauseFor(read(file('a', 'uploading')), 0)).toBe(15_000);
    expect(pauseFor(read(file('a', 'ready')), 0)).toBe(false);
    expect(pauseFor({ data: undefined, error: null }, 0)).toBe(false);
  });

  it('slows down when the same files are checked for long, until another one comes', () => {
    const pauseFor = createPauses();
    pauseFor(read(file('a', 'processing')), 0);
    expect(pauseFor(read(file('a', 'processing')), at(59))).toBe(3000);
    expect(pauseFor(read(file('a', 'processing')), at(60))).toBe(15_000);
    const both = read(file('a', 'processing'), file('b', 'processing'));
    expect(pauseFor(both, at(61))).toBe(3000);
  });

  it('goes on slowly after trouble that can pass, and stops when asking again cannot help', () => {
    const pauseFor = createPauses();
    const after = (code: 'NETWORK' | 'INTERNAL' | 'UNAUTHENTICATED' | 'FORBIDDEN') =>
      pauseFor({ data: [], error: new UplinkApiError(code, 'no') }, 0);
    expect([after('NETWORK'), after('INTERNAL')]).toEqual([15_000, 15_000]);
    expect([after('UNAUTHENTICATED'), after('FORBIDDEN')]).toEqual([false, false]);
  });
});
