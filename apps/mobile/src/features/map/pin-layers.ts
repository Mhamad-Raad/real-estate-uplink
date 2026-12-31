import type { LayerSpecification } from '@maplibre/maplibre-react-native';
import type { Theme } from '@uplink/design-tokens';
import { type Expression, FONTS } from '@uplink/map-style';
import { TRUE_SIZE_ZOOM } from './soft-circle';

export const PIN_IMAGE = 'price-pin';
export const PIN_SOURCE = 'pins';
export const CLUSTER_LAYER = 'cluster';

/** Past this zoom every house stands alone. */
export const CLUSTER_MAX_ZOOM = 15;
export const MAX_ZOOM = 18;
export const CLUSTER_RADIUS = 48;

type PinLayer = Extract<LayerSpecification, { type: 'circle' | 'symbol' }>;

const IS_CLUSTER = ['has', 'point_count'] as const;

/** Purple is the same in both modes, so what sits on it needs a light colour in both. */
const onPurple = ({ color, scheme }: Theme) => (scheme === 'dark' ? color.text : color.bg);

/** Purple circles with the count, as in the design. */
const clusterLayers = (theme: Theme): PinLayer[] => [
  {
    id: CLUSTER_LAYER,
    type: 'circle',
    source: PIN_SOURCE,
    filter: [...IS_CLUSTER],
    paint: {
      'circle-color': theme.color.purple,
      'circle-radius': ['step', ['get', 'point_count'], 18, 10, 22, 50, 27, 150, 32],
      'circle-stroke-width': 2,
      'circle-stroke-color': onPurple(theme),
      'circle-stroke-opacity': 0.5,
    },
  },
  {
    id: 'cluster-count',
    type: 'symbol',
    source: PIN_SOURCE,
    filter: [...IS_CLUSTER],
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-font': [...FONTS.bold],
      'text-size': 14,
      'text-allow-overlap': true,
    },
    paint: { 'text-color': onPurple(theme) },
  },
];

/**
 * A price on a pill. The pill is a distance-field image, so it takes token colours in both
 * modes and stays sharp at any size.
 */
type PillColours = { readonly fill: string; readonly edge: string; readonly text: string };

const priceLayer = (
  id: string,
  filter: Expression,
  { fill, edge, text }: PillColours,
): PinLayer => ({
  id,
  type: 'symbol',
  source: PIN_SOURCE,
  filter,
  layout: {
    'icon-image': PIN_IMAGE,
    'icon-text-fit': 'both',
    'icon-text-fit-padding': [5, 10, 5, 10],
    'icon-allow-overlap': true,
    'text-allow-overlap': true,
    'text-field': ['get', 'label'],
    'text-font': [...FONTS.bold],
    'text-size': 13,
  },
  paint: { 'icon-color': fill, 'icon-halo-color': edge, 'icon-halo-width': 1, 'text-color': text },
});

type Softness = { readonly fill: number; readonly edge: number };

/**
 * A house that hides its exact place: a circle it is somewhere in, as on its page, with no pin and
 * no price at a point where the house is not.
 */
const softCircleLayer = (
  id: string,
  filter: Expression,
  colour: string,
  { fill, edge }: Softness,
): PinLayer => ({
  id,
  type: 'circle',
  source: PIN_SOURCE,
  filter,
  paint: {
    'circle-color': colour,
    'circle-opacity': fill,
    'circle-stroke-color': colour,
    'circle-stroke-opacity': edge,
    'circle-stroke-width': 2,
    // A fixed size on the ground doubles on screen with every zoom.
    'circle-radius': [
      'interpolate',
      ['exponential', 2],
      ['zoom'],
      TRUE_SIZE_ZOOM,
      ['get', 'radius'],
      MAX_ZOOM,
      ['*', ['get', 'radius'], 2 ** (MAX_ZOOM - TRUE_SIZE_ZOOM)],
    ],
  },
});

/**
 * Soft circles at the bottom, as close up they cover much of the map, then clusters, and prices on
 * top. The tapped house has its own layer, so a tap changes one filter and never lays out the
 * others again.
 */
export const pinLayers = (theme: Theme, selectedId: string | undefined): PinLayer[] => {
  const { color } = theme;
  const isSelected: Expression = ['==', ['get', 'id'], selectedId ?? ''];
  const isHouse: Expression = ['!', [...IS_CLUSTER]];
  const isSoft: Expression = ['==', ['get', 'precision'], 'approximate'];
  const isExact: Expression = ['!', isSoft];
  const isOther: Expression = ['!', isSelected];
  return [
    softCircleLayer('soft', ['all', isHouse, isSoft, isOther], color.accent, {
      fill: 0.18,
      edge: 0.6,
    }),
    softCircleLayer('soft-selected', ['all', isHouse, isSoft, isSelected], color.accent, {
      fill: 0.4,
      edge: 1,
    }),
    ...clusterLayers(theme),
    priceLayer('price', ['all', isHouse, isExact, isOther], {
      fill: color.surface,
      edge: color.lineStrong,
      text: color.accent,
    }),
    priceLayer('price-selected', ['all', isHouse, isExact, isSelected], {
      fill: color.accent,
      edge: color.accent,
      text: color.onAccent,
    }),
  ];
};
