export type Rect = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

type Size = Pick<Rect, 'width' | 'height'>;

const coverScale = (photo: Size, frame: Size) =>
  Math.max(frame.width / photo.width, frame.height / photo.height);

/** The whole photo at the size that just covers `frame`, and how much it grows to cover `target`. */
export const photoBox = (photo: Size, frame: Size, target: Size) => {
  const scale = coverScale(photo, frame);
  return {
    width: photo.width * scale,
    height: photo.height * scale,
    growth: coverScale(photo, target) / scale,
  };
};

const between = (from: number, to: number, progress: number) => {
  'worklet';
  return from + (to - from) * progress;
};

/** The frame on its way from the card to the hero. */
export const frameAt = (from: Rect, to: Rect, progress: number): Rect => {
  'worklet';
  return {
    x: between(from.x, to.x, progress),
    y: between(from.y, to.y, progress),
    width: between(from.width, to.width, progress),
    height: between(from.height, to.height, progress),
  };
};

/**
 * The scales that draw `frame` with a view laid out as `target`. The photo inside undoes the
 * stretch, so it only grows evenly. Scales run on the UI thread without a new layout.
 */
export const scalesAt = (frame: Size, target: Size, growth: number, progress: number) => {
  'worklet';
  const scaleX = frame.width / target.width;
  const scaleY = frame.height / target.height;
  const zoom = between(1, growth, progress);
  return { scaleX, scaleY, photoScaleX: zoom / scaleX, photoScaleY: zoom / scaleY };
};

/** Whether enough of the card is on screen for its photo to fly from there. */
export const isOnScreen = ({ x, y, width, height }: Rect, screen: Size) =>
  width > 0 &&
  height > 0 &&
  x + width / 2 >= 0 &&
  x + width / 2 <= screen.width &&
  y + height > 0 &&
  y < screen.height;
