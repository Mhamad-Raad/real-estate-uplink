import type { LayerSpecification } from '@maplibre/maplibre-react-native';
import type { Theme } from '@uplink/design-tokens';
import { FONTS } from './map-style';
import type { Expression } from './map-style/expression';

export const PIN_IMAGE = 'price-pin';
export const PIN_SOURCE = 'pins';
export const CLUSTER_LAYER = 'cluster';

/** Past this zoom every house has its own price pin. */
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

/**
 * Clusters first and prices on top. The tapped pin has its own top layer in the accent colour,
 * so a tap changes one filter and never lays out the other pins again.
 */
export const pinLayers = (theme: Theme, selectedId: string | undefined): PinLayer[] => {
  const { color } = theme;
  const isSelected: Expression = ['==', ['get', 'id'], selectedId ?? ''];
  return [
    ...clusterLayers(theme),
    priceLayer('price', ['all', ['!', [...IS_CLUSTER]], ['!', isSelected]], {
      fill: color.surface,
      edge: color.lineStrong,
      text: color.accent,
    }),
    priceLayer('price-selected', ['all', ['!', [...IS_CLUSTER]], isSelected], {
      fill: color.accent,
      edge: color.accent,
      text: color.onAccent,
    }),
  ];
};
