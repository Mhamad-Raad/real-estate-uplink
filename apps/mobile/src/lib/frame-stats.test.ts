import {
  addFrame,
  FRAME_BUDGET_MS,
  NO_FRAMES,
  summarizeFrames,
  type FrameStats,
} from './frame-stats';

const record = (frames: readonly number[]): FrameStats => frames.reduce(addFrame, NO_FRAMES);

describe('frame stats', () => {
  it('reports nothing before the first frame', () => {
    expect(summarizeFrames(NO_FRAMES)).toEqual({
      averageFps: 0,
      slowPercent: 0,
      worstMs: 0,
      frames: 0,
    });
  });

  it('gives 60 fps and no slow frames for steady 60 Hz frames', () => {
    const summary = summarizeFrames(record(Array.from({ length: 120 }, () => FRAME_BUDGET_MS)));
    expect(summary.averageFps).toBeCloseTo(60, 6);
    expect(summary.slowPercent).toBe(0);
    expect(summary.worstMs).toBeCloseTo(FRAME_BUDGET_MS, 6);
    expect(summary.frames).toBe(120);
  });

  it('gives 120 fps on a 120 Hz screen', () => {
    expect(summarizeFrames(record([8.33, 8.33, 8.34])).averageFps).toBeCloseTo(120, 0);
  });

  it('counts frames over the budget, the worst one, and the time they cost', () => {
    const summary = summarizeFrames(record([16.7, 16.7, 50, 16.6]));
    expect(summary.slowPercent).toBe(25);
    expect(summary.worstMs).toBe(50);
    expect(summary.averageFps).toBeCloseTo(4000 / 100, 6);
  });

  it('does not call a frame slow for a little timer wobble', () => {
    expect(summarizeFrames(record([17.2, 16.1])).slowPercent).toBe(0);
    expect(summarizeFrames(record([17.9, 16.1])).slowPercent).toBe(50);
  });

  it('ignores frames without a real length', () => {
    expect(record([0, -4, Number.NaN, Number.POSITIVE_INFINITY])).toEqual(NO_FRAMES);
  });
});
