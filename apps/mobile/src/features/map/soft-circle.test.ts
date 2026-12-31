import { softCircleRadius, softCircleWidth } from './soft-circle';

describe('softCircleRadius', () => {
  it('covers 300 m on the ground in both cities at zoom 12', () => {
    // 1 pt is 15.5 m in Slemani and 15.4 m in Erbil.
    expect(softCircleRadius([45.43, 35.56])).toBeCloseTo(19.3, 1);
    expect(softCircleRadius([44.01, 36.19])).toBeCloseTo(19.5, 1);
  });
});

describe('softCircleWidth', () => {
  it('doubles with every zoom from 12 on, and keeps its size farther out', () => {
    expect(softCircleWidth(19, 9)).toBe(38);
    expect(softCircleWidth(19, 12)).toBe(38);
    expect(softCircleWidth(19, 14)).toBe(152);
  });
});
