// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { describeError, isAbortError } from '../src/viewer.ts';

describe('isAbortError', () => {
  it('knows a room change stopped by a newer one', () => {
    const aborted = new Error('Loading was aborted.');
    aborted.name = 'AbortError';
    expect(isAbortError(aborted)).toBe(true);
  });

  it.each([new Error('Tile 0_0 failed'), 'AbortError', undefined])(
    'treats %o as a failure',
    (error) => {
      expect(isAbortError(error)).toBe(false);
    },
  );
});

describe('describeError', () => {
  it('keeps the detail within the bridge limit', () => {
    expect(describeError(new Error('x'.repeat(900)))).toHaveLength(500);
    expect(describeError('plain')).toBe('plain');
  });
});
