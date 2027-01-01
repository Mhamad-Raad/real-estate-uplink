import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import type { Palette } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import { baseLayers, TILES } from './base-layers.ts';
import { labelLayers } from './label-layers.ts';

export type { Expression } from './expression.ts';
export { FONTS } from './label-layers.ts';

/** Where the map's tiles and fonts come from; the dashboard's content policy allows it by name. */
export const OPENFREEMAP = 'https://tiles.openfreemap.org';

/** Their licences require this wherever the map is shown. */
export const MAP_ATTRIBUTION =
  '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/**
 * Our own map style in the brand colours, on free OpenStreetMap tiles from OpenFreeMap.
 * No key and no account. Works for dark and light: pass the palette of the mode on screen.
 */
export const createMapStyle = (color: Palette, locale: Locale): StyleSpecification => ({
  version: 8,
  name: 'Uplink',
  sources: {
    [TILES]: {
      type: 'vector',
      url: `${OPENFREEMAP}/planet`,
      attribution: MAP_ATTRIBUTION,
    },
  },
  glyphs: `${OPENFREEMAP}/fonts/{fontstack}/{range}.pbf`,
  layers: [...baseLayers(color), ...labelLayers(color, locale)],
});
