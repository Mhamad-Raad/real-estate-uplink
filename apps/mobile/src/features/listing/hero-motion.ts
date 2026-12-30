/**
 * Pulling the page past its top grows the photo from its bottom edge, so it always fills the gap.
 * Android never reports a pull: it stretches the whole page itself.
 */
export const stretchAt = (scrollY: number, height: number, isStill: boolean) => {
  'worklet';
  const pull = isStill ? 0 : Math.max(0, -scrollY);
  return { translateY: -pull / 2, scale: 1 + pull / height };
};

type Size = { readonly width: number; readonly height: number };

/** The radius of a circle around a point halfway across that covers the whole screen. */
export const coverRadius = (y: number, { width, height }: Size) =>
  Math.ceil(Math.hypot(width / 2, Math.max(y, height - y)));

/** The dark room starts to open after the light, and both cover the screen at the end. */
const ROOM_FOLLOWS = 0.25;

/** How open the light and the dark room are (0 to 1), at a point in the door's time. */
export const doorAt = (progress: number) => {
  'worklet';
  const room = Math.max(0, (progress - ROOM_FOLLOWS) / (1 - ROOM_FOLLOWS));
  // Slow to start and then rushing past, like walking through.
  return { light: progress * progress, room: room * room };
};
