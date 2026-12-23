import { GLOW_START, offsetOf, OPEN_START, STAGGER, TOTAL } from './splash-timeline';

it('ends within the 1.2 s the design allows', () => {
  expect(TOTAL).toBeLessThanOrEqual(1200);
});

it('turns the centre violet only after the last square is in', () => {
  expect(GLOW_START).toBeGreaterThan(STAGGER * 8);
  expect(OPEN_START).toBeGreaterThan(GLOW_START);
});

it('opens the corners outward and keeps the centre in place', () => {
  expect(offsetOf(0)).toEqual({ across: -1, down: -1 });
  expect(offsetOf(4)).toEqual({ across: 0, down: 0 });
  expect(offsetOf(8)).toEqual({ across: 1, down: 1 });
});
