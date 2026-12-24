import { describe, expect, it } from 'vitest';
import { nextDay } from './daily-chart';
import { dayToDate, isAllZero, valueScale } from './overview-numbers';

describe('overview numbers', () => {
  it.each([
    [0, 1, [0, 1]],
    [1, 2, [0, 1, 2]],
    [3, 4, [0, 2, 4]],
    [7, 8, [0, 4, 8]],
    [40, 40, [0, 20, 40]],
    [41, 50, [0, 25, 50]],
    [5, 6, [0, 3, 6]],
    [480, 500, [0, 250, 500]],
    [9_100, 10_000, [0, 5_000, 10_000]],
  ])('puts a top of %s on round ticks', (largest, top, ticks) => {
    expect(valueScale(largest)).toEqual({ top, ticks });
  });

  it('never puts the top below the largest value', () => {
    for (let largest = 1; largest < 2_000; largest += 7) {
      expect(valueScale(largest).top).toBeGreaterThanOrEqual(largest);
    }
  });

  it('reads a day as noon in Iraq', () => {
    expect(dayToDate('2026-12-20').toISOString()).toBe('2026-12-20T09:00:00.000Z');
  });

  it('knows a quiet fortnight', () => {
    expect(isAllZero([{ day: '2026-12-20', count: 0 }])).toBe(true);
    expect(isAllZero([{ day: '2026-12-20', count: 1 }])).toBe(false);
  });

  it('moves between days in reading order', () => {
    expect(nextDay('ArrowLeft', 3, 14, 'ckb')).toBe(4);
    expect(nextDay('ArrowRight', 3, 14, 'en')).toBe(4);
    expect(nextDay('ArrowLeft', 3, 14, 'en')).toBe(2);
    expect(nextDay('Home', 3, 14, 'ar')).toBe(0);
    expect(nextDay('End', 3, 14, 'ar')).toBe(13);
    expect(nextDay('ArrowRight', 13, 14, 'en')).toBeUndefined();
    expect(nextDay('Enter', 3, 14, 'en')).toBeUndefined();
  });
});
