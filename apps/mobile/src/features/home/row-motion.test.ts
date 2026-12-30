import { cardScreenX, distanceFromStart, longestScroll, photoShift, ROW_GAP } from './row-motion';

const cardWidth = 312;
const screenWidth = 390;
const STEP = cardWidth + ROW_GAP;
const REACH = 24;

it('counts the way from the first card in both directions', () => {
  const longest = longestScroll({ count: 5, cardWidth, screenWidth });
  expect(longest).toBe(40 + 5 * cardWidth + 4 * ROW_GAP - screenWidth);
  expect(distanceFromStart(0, longest, false)).toBe(0);
  expect(distanceFromStart(longest, longest, true)).toBe(0);
  expect(distanceFromStart(longest - STEP, longest, true)).toBe(STEP);
});

it('does not scroll a row that fits', () => {
  expect(longestScroll({ count: 1, cardWidth, screenWidth })).toBe(0);
});

it('knows where a card is, mirrored in right-to-left', () => {
  const first = { index: 0, cardWidth, distance: 0 };
  expect(cardScreenX(first, screenWidth, false)).toBe(20);
  expect(cardScreenX(first, screenWidth, true)).toBe(screenWidth - 20 - cardWidth);
  const second = { index: 1, cardWidth, distance: STEP };
  expect(cardScreenX(second, screenWidth, false)).toBe(20);
  expect(cardScreenX(second, screenWidth, true)).toBe(screenWidth - 20 - cardWidth);
});

it('holds the photo back against the way the card moves', () => {
  const at = (distance: number, isRtl: boolean) =>
    photoShift({ index: 1, cardWidth, distance }, REACH, isRtl);
  expect(at(STEP, false)).toBeCloseTo(0);
  expect(at(STEP * 1.5, false)).toBeCloseTo(REACH / 2);
  expect(at(STEP * 0.5, false)).toBeCloseTo(-REACH / 2);
  expect(at(STEP * 1.5, true)).toBeCloseTo(-REACH / 2);
  expect(at(STEP * 0.5, true)).toBeCloseTo(REACH / 2);
});

it('never moves the photo past its spare width', () => {
  const far = { index: 0, cardWidth, distance: STEP * 9 };
  expect(photoShift(far, REACH, false)).toBe(REACH);
  expect(photoShift({ ...far, index: 20 }, REACH, false)).toBe(-REACH);
});
