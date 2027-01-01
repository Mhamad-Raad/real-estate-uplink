/** Where the map's tiles and fonts come from; the dashboard's content policy allows it by name. */
export const OPENFREEMAP = 'https://tiles.openfreemap.org';

/** OpenFreeMap's own glyph files. Only for a map that takes `KURDISH_RANGE` from our `glyphs/`. */
export const OPENFREEMAP_GLYPHS = `${OPENFREEMAP}/fonts/{fontstack}/{range}.pbf`;

/** The glyph file in which our copy differs: it has the joined Kurdish letters. */
export const KURDISH_RANGE = '64256-64511';

/**
 * The glyph files in `glyphs/`: every script that place and street names in Slemani and Erbil are
 * written in (Latin, Arabic, Syriac, punctuation).
 */
export const GLYPH_RANGES = [
  '0-255',
  '256-511',
  '1536-1791',
  '1792-2047',
  '7680-7935',
  '8192-8447',
  KURDISH_RANGE,
  '65024-65279',
] as const;
