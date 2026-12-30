import { screenPadding, space } from '@uplink/design-tokens';

export const ROW_GAP = space[3];

type Row = { readonly count: number; readonly cardWidth: number; readonly screenWidth: number };

/** How far a row of cards can scroll. */
export const longestScroll = ({ count, cardWidth, screenWidth }: Row) =>
  Math.max(0, screenPadding * 2 + count * (cardWidth + ROW_GAP) - ROW_GAP - screenWidth);

/**
 * How far the row has moved from its first card. Both platforms report the offset from the left
 * edge, so a right-to-left row starts at its longest offset.
 */
export const distanceFromStart = (offset: number, longest: number, isRtl: boolean) => {
  'worklet';
  return isRtl ? longest - offset : offset;
};

type Place = { readonly index: number; readonly cardWidth: number; readonly distance: number };

/** The card's left edge on the screen. */
export const cardScreenX = (
  { index, cardWidth, distance }: Place,
  screenWidth: number,
  isRtl: boolean,
) => {
  const fromStart = screenPadding + index * (cardWidth + ROW_GAP) - distance;
  return isRtl ? screenWidth - fromStart - cardWidth : fromStart;
};

/**
 * How far to the right a card's photo sits from its middle. Zero when the card is snapped in place;
 * a card leaving at the start holds its photo back, one arriving from the end brings it along late.
 */
export const photoShift = (
  { index, cardWidth, distance }: Place,
  reach: number,
  isRtl: boolean,
) => {
  'worklet';
  const steps = distance / (cardWidth + ROW_GAP) - index;
  const shift = Math.min(1, Math.max(-1, steps)) * reach;
  return isRtl ? -shift : shift;
};
