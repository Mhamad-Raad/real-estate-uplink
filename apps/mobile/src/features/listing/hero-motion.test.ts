import { coverRadius, doorAt, stretchAt } from './hero-motion';

const HEIGHT = 370;

describe('stretchAt', () => {
  it('leaves the photo alone while the page scrolls down', () => {
    expect(stretchAt(200, HEIGHT, false).scale).toBe(1);
    expect(stretchAt(0, HEIGHT, false).scale).toBe(1);
  });

  it('fills the pull and keeps the bottom edge in place', () => {
    const { translateY, scale } = stretchAt(-100, HEIGHT, false);
    const middle = HEIGHT / 2 + translateY;
    expect(middle - (HEIGHT * scale) / 2).toBeCloseTo(-100);
    expect(middle + (HEIGHT * scale) / 2).toBeCloseTo(HEIGHT);
  });

  it('stays still with Reduce Motion', () => {
    expect(stretchAt(-100, HEIGHT, true).scale).toBe(1);
  });
});

it('opens the door wide enough to reach every corner', () => {
  const screen = { width: 390, height: 844 };
  expect(coverRadius(300, screen)).toBeGreaterThanOrEqual(Math.hypot(195, 544));
  expect(coverRadius(700, screen)).toBeGreaterThanOrEqual(Math.hypot(195, 700));
});

it('lets the light lead and ends with the room fully open', () => {
  expect(doorAt(0)).toEqual({ light: 0, room: 0 });
  expect(doorAt(0.5).light).toBeGreaterThan(doorAt(0.5).room);
  expect(doorAt(1)).toEqual({ light: 1, room: 1 });
});
