import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import type { Palette } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import { baseLayers, TILES } from './base-layers.ts';
import { OPENFREEMAP } from './glyphs.ts';
import { labelLayers } from './label-layers.ts';

export type { Expression } from './expression.ts';
export { GLYPH_RANGES, KURDISH_RANGE, OPENFREEMAP, OPENFREEMAP_GLYPHS } from './glyphs.ts';
export { FONTS } from './label-layers.ts';

/** Their licences require this wherever the map is shown. */
export const MAP_ATTRIBUTION =
  '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/**
 * Our own map style in the brand colours, on free OpenStreetMap tiles from OpenFreeMap.
 * No key and no account. Works for dark and light: pass the palette of the mode on screen.
 * `glyphs` is where the app serves this package's glyph files; only they have the joined Kurdish
 * letters that the labels ask for (`kurdish-letters.ts`).
 */
export const createMapStyle = (
  color: Palette,
  locale: Locale,
  glyphs: string,
): StyleSpecification => ({
  version: 8,
  name: 'Uplink',
  sources: {
    [TILES]: {
      type: 'vector',
      url: `${OPENFREEMAP}/planet`,
      attribution: MAP_ATTRIBUTION,
    },
  },
  glyphs,
  layers: [...baseLayers(color), ...labelLayers(color, locale)],
});
