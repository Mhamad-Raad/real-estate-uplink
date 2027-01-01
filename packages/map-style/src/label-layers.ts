import type { LayerSpecification } from '@maplibre/maplibre-gl-style-spec';
import type { Palette } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import { TILES } from './base-layers.ts';
import { joinedLetters } from './kurdish-letters.ts';
import { placeName } from './place-names.ts';

/** The glyph files have these names; the Kurdish and Arabic letters in them are Noto Naskh Arabic. */
export const FONTS = { regular: ['Noto Sans Regular'], bold: ['Noto Sans Bold'] } as const;

type Stop = readonly [zoom: number, size: number];

type Label = {
  readonly id: string;
  readonly sourceLayer: string;
  readonly classes: readonly string[];
  readonly color: string;
  readonly size: readonly [Stop, Stop];
  readonly isBold?: boolean;
  /** Street names follow their street. */
  readonly isAlongLine?: boolean;
  readonly minzoom?: number;
};

const label = (
  {
    id,
    sourceLayer,
    classes,
    color,
    size,
    isBold = false,
    isAlongLine = false,
    minzoom = 0,
  }: Label,
  locale: Locale,
  halo: string,
): LayerSpecification => ({
  id,
  type: 'symbol',
  source: TILES,
  'source-layer': sourceLayer,
  minzoom,
  filter: ['in', ['get', 'class'], ['literal', [...classes]]],
  layout: {
    'text-field': joinedLetters(placeName(locale)),
    'text-font': [...(isBold ? FONTS.bold : FONTS.regular)],
    'text-size': ['interpolate', ['linear'], ['zoom'], ...size[0], ...size[1]],
    'text-padding': 4,
    ...(isAlongLine
      ? { 'symbol-placement': 'line', 'text-max-angle': 30 }
      : { 'text-max-width': 8 }),
  },
  // A halo in the land colour keeps names readable where they cross roads.
  paint: { 'text-color': color, 'text-halo-color': halo, 'text-halo-width': 1.5 },
});

/** Street, area and city names. Arabic-script names need the larger sizes to stay readable. */
export const labelLayers = (color: Palette, locale: Locale): LayerSpecification[] =>
  [
    {
      id: 'street-name',
      sourceLayer: 'transportation_name',
      classes: ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'],
      color: color.text3,
      size: [
        [13, 11],
        [18, 15],
      ],
      isAlongLine: true,
      minzoom: 13,
    } as const,
    {
      id: 'area-name',
      sourceLayer: 'place',
      classes: ['suburb', 'neighbourhood', 'quarter', 'village', 'hamlet'],
      color: color.text2,
      size: [
        [11, 12],
        [16, 16],
      ],
      minzoom: 11,
    } as const,
    {
      id: 'city-name',
      sourceLayer: 'place',
      classes: ['city', 'town'],
      color: color.text,
      size: [
        [6, 13],
        [14, 20],
      ],
      isBold: true,
    } as const,
  ].map((spec: Label) => label(spec, locale, color.bg));
