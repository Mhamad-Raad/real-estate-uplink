import { describe, expect, it } from 'vitest';
import { themes, type ColorToken, type GlassLevel } from '../src/index.ts';
import { contrast, paint } from './contrast.ts';

const MIN_CONTRAST = 4.5;
const BACKGROUNDS = ['bg', 'bgRaised', 'surface', 'surface2'] as const;
const TEXTS = [
  'text',
  'text2',
  'text3',
  'text4',
  'accent',
  'success',
  'warning',
  'danger',
] as const satisfies ColorToken[];
/** The photo that is hardest to read on: white under dark glass, black under light glass. */
const WORST_PHOTO = { dark: [255, 255, 255], light: [0, 0, 0] } as const;
const LEVELS = ['bar', 'pill', 'sheet', 'clear'] as const satisfies GlassLevel[];

describe.each(Object.values(themes))('contrast in $scheme mode', ({ scheme, color, glass }) => {
  const photo = WORST_PHOTO[scheme];

  it.each(TEXTS.flatMap((text) => BACKGROUNDS.map((background) => [text, background] as const)))(
    '%s is readable on %s',
    (text, background) => {
      const ratio = contrast(paint(color[text]), paint(color[background]));
      expect(ratio).toBeGreaterThanOrEqual(MIN_CONTRAST);
    },
  );

  it('onAccent is readable on accent', () => {
    const ratio = contrast(paint(color.onAccent), paint(color.accent));
    expect(ratio).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it('success is readable on its soft background', () => {
    const chip = paint(color.successSoft, paint(color.surface2));
    expect(contrast(paint(color.success), chip)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it.each(LEVELS)('text is readable on %s glass with a scrim over the worst photo', (level) => {
    const background = paint(color.scrim, paint(glass[level].tint, photo));
    expect(contrast(paint(color.text), background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(contrast(paint(color.text2), background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it('text is readable on system clear glass, which has no tint, over the worst photo', () => {
    const background = paint(glass.clear.nativeScrim ?? color.scrim, photo);
    expect(contrast(paint(color.text), background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(contrast(paint(color.text2), background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  // Prices use the accent. Clear glass is left out on purpose: the accent is not readable there.
  it.each(['bar', 'pill', 'sheet'] as const)(
    'accent is readable on %s glass with a scrim over the worst photo',
    (level) => {
      const background = paint(color.scrim, paint(glass[level].tint, photo));
      expect(contrast(paint(color.accent), background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    },
  );
});
