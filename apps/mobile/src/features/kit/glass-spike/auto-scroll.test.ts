import { AUTO_SCROLL, runPhase, SCROLL_START, stepScroll } from './auto-scroll';

const plan = { settleMs: 500, durationMs: 10_000, pointsPerSecond: 1_000 } as const;

describe('runPhase', () => {
  it('settles, then scrolls for the planned time, then stops', () => {
    expect(runPhase(0, plan)).toBe('settle');
    expect(runPhase(499, plan)).toBe('settle');
    expect(runPhase(500, plan)).toBe('scroll');
    expect(runPhase(10_499, plan)).toBe('scroll');
    expect(runPhase(10_500, plan)).toBe('done');
  });

  it('uses the shared plan by default', () => {
    expect(runPhase(AUTO_SCROLL.settleMs + AUTO_SCROLL.durationMs)).toBe('done');
  });
});

describe('stepScroll', () => {
  it('moves down at a fixed speed, whatever the frame length', () => {
    expect(stepScroll(SCROLL_START, 16, 10_000, 1_000)).toEqual({ offset: 16, direction: 1 });
    expect(stepScroll({ offset: 100, direction: 1 }, 250, 10_000, 1_000)).toEqual({
      offset: 350,
      direction: 1,
    });
  });

  it('turns at the end and at the top', () => {
    expect(stepScroll({ offset: 950, direction: 1 }, 100, 1_000, 1_000)).toEqual({
      offset: 950,
      direction: -1,
    });
    expect(stepScroll({ offset: 30, direction: -1 }, 100, 1_000, 1_000)).toEqual({
      offset: 70,
      direction: 1,
    });
  });

  it('stays on the list after a frame longer than the whole list', () => {
    const next = stepScroll({ offset: 200, direction: 1 }, 2_500, 1_000, 1_000);
    expect(next).toEqual({ offset: 700, direction: 1 });
  });

  it('brings an offset back onto a list that got shorter', () => {
    expect(stepScroll({ offset: 5_000, direction: 1 }, 100, 1_000, 1_000)).toEqual({
      offset: 900,
      direction: -1,
    });
  });

  it('stays at the top while the list has nothing to scroll', () => {
    expect(stepScroll({ offset: 40, direction: -1 }, 16, 0, 1_000)).toEqual(SCROLL_START);
    expect(stepScroll({ offset: 40, direction: 1 }, 16, -20, 1_000)).toEqual(SCROLL_START);
  });

  it('does not move for a frame without length', () => {
    expect(stepScroll({ offset: 40, direction: 1 }, -5, 1_000, 1_000)).toEqual({
      offset: 40,
      direction: 1,
    });
  });
});
