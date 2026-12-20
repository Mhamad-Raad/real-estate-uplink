import { moveEnd, toFraction, toValue } from './range';

const scale = { min: 0, max: 500, step: 100 };

describe('toFraction', () => {
  it('places values on the track', () => {
    expect(toFraction(250, scale)).toBe(0.5);
    expect(toFraction(900, scale)).toBe(1);
    expect(toFraction(-5, scale)).toBe(0);
  });

  it('survives a track without length', () => {
    expect(toFraction(5, { min: 5, max: 5, step: 1 })).toBe(0);
  });
});

describe('toValue', () => {
  it('snaps to the nearest step', () => {
    expect(toValue(0.52, scale)).toBe(300);
    expect(toValue(0.49, scale)).toBe(200);
  });

  it('reaches the end even when it is not a whole step away', () => {
    expect(toValue(1, { min: 0, max: 450, step: 100 })).toBe(450);
  });

  it('stays on the track', () => {
    expect(toValue(-1, scale)).toBe(0);
    expect(toValue(2, scale)).toBe(500);
  });
});

describe('moveEnd', () => {
  it('moves one end and keeps the other', () => {
    expect(moveEnd([100, 400], 0, 200, scale)).toEqual([200, 400]);
    expect(moveEnd([100, 400], 1, 300, scale)).toEqual([100, 300]);
  });

  it('never lets the ends cross or leave the track', () => {
    expect(moveEnd([100, 400], 0, 500, scale)).toEqual([400, 400]);
    expect(moveEnd([100, 400], 1, 0, scale)).toEqual([100, 100]);
    expect(moveEnd([100, 400], 0, -100, scale)).toEqual([0, 400]);
    expect(moveEnd([100, 400], 1, 900, scale)).toEqual([100, 500]);
  });
});
