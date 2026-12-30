import { frameAt, isOnScreen, photoBox, scalesAt, type Rect } from './flight-path';

const PHOTO = { width: 1500, height: 1000 };
const CARD: Rect = { x: 20, y: 300, width: 312, height: 390 };
const THUMBNAIL: Rect = { x: 250, y: 500, width: 112, height: 112 };
const HERO: Rect = { x: 0, y: 0, width: 390, height: 370 };

it('starts at the card and ends at the hero', () => {
  expect(frameAt(CARD, HERO, 0)).toEqual(CARD);
  expect(frameAt(CARD, HERO, 1)).toEqual(HERO);
});

it.each([
  ['a large card', CARD],
  ['a small card', THUMBNAIL],
])('never stretches the photo or leaves a gap, from %s', (_, from) => {
  const box = photoBox(PHOTO, from, HERO);
  expect(box.width / box.height).toBeCloseTo(PHOTO.width / PHOTO.height);
  for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
    const frame = frameAt(from, HERO, progress);
    const scales = scalesAt(frame, HERO, box.growth, progress);
    const across = scales.scaleX * scales.photoScaleX;
    const down = scales.scaleY * scales.photoScaleY;
    expect(across).toBeCloseTo(down);
    expect(box.width * across).toBeGreaterThanOrEqual(frame.width - 0.001);
    expect(box.height * down).toBeGreaterThanOrEqual(frame.height - 0.001);
  }
});

it('flies only from a card that is on screen', () => {
  const screen = { width: 390, height: 844 };
  expect(isOnScreen(CARD, screen)).toBe(true);
  expect(isOnScreen({ ...CARD, x: -300 }, screen)).toBe(false);
  expect(isOnScreen({ ...CARD, x: 380 }, screen)).toBe(false);
  expect(isOnScreen({ ...CARD, y: 900 }, screen)).toBe(false);
  expect(isOnScreen({ ...CARD, width: 0 }, screen)).toBe(false);
});
