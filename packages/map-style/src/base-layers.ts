import type { LayerSpecification } from '@maplibre/maplibre-gl-style-spec';
import type { Palette } from '@uplink/design-tokens';
import type { Expression } from './expression.ts';

export const TILES = 'openmaptiles';

type LineWidth = readonly (readonly [zoom: number, width: number])[];

/** Line width that grows with the zoom, so streets keep their weight when zooming in. */
const widthByZoom = (stops: LineWidth): Expression => [
  'interpolate',
  ['exponential', 1.5],
  ['zoom'],
  ...stops.flat(),
];

const fill = (
  id: string,
  sourceLayer: string,
  color: string,
  opacity: number,
  classes?: readonly string[],
): LayerSpecification => ({
  id,
  type: 'fill',
  source: TILES,
  'source-layer': sourceLayer,
  ...(classes && { filter: ['in', ['get', 'class'], ['literal', [...classes]]] }),
  paint: { 'fill-color': color, 'fill-opacity': opacity },
});

const road = (
  id: string,
  classes: readonly string[],
  color: string,
  width: LineWidth,
  minzoom = 0,
): LayerSpecification => ({
  id,
  type: 'line',
  source: TILES,
  'source-layer': 'transportation',
  minzoom,
  filter: ['in', ['get', 'class'], ['literal', [...classes]]],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': color, 'line-width': widthByZoom(width) },
});

/** Land, water, parks, buildings, roads and borders, drawn in the brand colours. */
export const baseLayers = (color: Palette): LayerSpecification[] => [
  { id: 'background', type: 'background', paint: { 'background-color': color.bg } },
  fill('residential', 'landuse', color.bgRaised, 0.7, ['residential', 'suburb', 'neighbourhood']),
  fill('green', 'landcover', color.success, 0.05, ['grass', 'wood', 'farmland']),
  fill('park', 'park', color.success, 0.07),
  fill('water', 'water', color.accentDeep, 0.45),
  {
    id: 'waterway',
    type: 'line',
    source: TILES,
    'source-layer': 'waterway',
    paint: { 'line-color': color.accentDeep, 'line-opacity': 0.6, 'line-width': 1.2 },
  },
  {
    id: 'building',
    type: 'fill',
    source: TILES,
    'source-layer': 'building',
    minzoom: 14,
    paint: { 'fill-color': color.surface2, 'fill-outline-color': color.line },
  },
  road('road-service', ['service', 'track'], color.line, [
    [14, 0.5],
    [18, 6],
  ]),
  road('road-minor', ['minor'], color.line, [
    [12, 0.5],
    [18, 10],
  ]),
  road('road-secondary', ['secondary', 'tertiary'], color.lineStrong, [
    [10, 0.6],
    [18, 14],
  ]),
  road('road-primary', ['primary', 'trunk'], color.text4, [
    [8, 0.6],
    [18, 16],
  ]),
  road('road-motorway', ['motorway'], color.purple, [
    [6, 0.8],
    [18, 18],
  ]),
  {
    id: 'border',
    type: 'line',
    source: TILES,
    'source-layer': 'boundary',
    filter: ['<=', ['get', 'admin_level'], 4],
    paint: { 'line-color': color.text4, 'line-dasharray': [3, 2], 'line-opacity': 0.6 },
  },
];
