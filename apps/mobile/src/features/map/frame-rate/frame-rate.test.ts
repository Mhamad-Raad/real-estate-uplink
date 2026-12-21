import { frameRate } from './frame-rate';

describe('frameRate', () => {
  it('counts 60 fps and no slow frames for steady 16.7 ms frames', () => {
    expect(frameRate(Array.from({ length: 60 }, () => 1000 / 60))).toEqual({
      fps: 60,
      slowFrames: 0,
    });
  });

  it('counts frames that missed a refresh', () => {
    const times = [...Array.from({ length: 50 }, () => 1000 / 60), 50, 50, 40];
    const { fps, slowFrames } = frameRate(times);
    expect(slowFrames).toBe(3);
    expect(fps).toBeLessThan(60);
  });

  it('shows 0 before any frame', () => {
    expect(frameRate([])).toEqual({ fps: 0, slowFrames: 0 });
  });
});
