import type { LayerSpecification } from '@maplibre/maplibre-react-native';
import type { Theme } from '@uplink/design-tokens';
import { FONTS } from './map-style';
import type { Expression } from './map-style/expression';

export const PIN_IMAGE = 'price-pin';
export const PIN_SOURCE = 'pins';

/** Past this zoom every house has its own price pin. */
export const CLUSTER_MAX_ZOOM = 15;
export const MAX_ZOOM = 18;
export const CLUSTER_RADIUS = 48;

type PinLayer = Extract<LayerSpecification, { type: 'circle' | 'symbol' }>;

const IS_CLUSTER = ['has', 'point_count'] as const;

/** Purple circles with the count, as in the design. */
const clusterLayers = ({ color, scheme }: Theme): PinLayer[] => [
  {
    id: 'cluster',
    type: 'circle',
    source: PIN_SOURCE,
    filter: [...IS_CLUSTER],
    paint: {
      'circle-color': color.purple,
      'circle-radius': ['step', ['get', 'point_count'], 18, 10, 22, 50, 27, 150, 32],
      'circle-stroke-width': 2,
      'circle-stroke-color': color.accent,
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
    // Purple is the same in both modes, so the count needs a light colour in both.
    paint: { 'text-color': scheme === 'dark' ? color.text : color.bg },
  },
];

/**
 * A price on a pill. The pill is a distance-field image, so it takes token colours in both
 * modes and stays sharp at any size. The tapped pin turns to the accent colour.
 */
const priceLayer = ({ color }: Theme, selectedId: string | undefined): PinLayer => {
  const isSelected: Expression = ['==', ['get', 'id'], selectedId ?? ''];
  return {
    id: 'price',
    type: 'symbol',
    source: PIN_SOURCE,
    filter: ['!', [...IS_CLUSTER]],
    layout: {
      'icon-image': PIN_IMAGE,
      'icon-text-fit': 'both',
      'icon-text-fit-padding': [5, 10, 5, 10],
      'icon-allow-overlap': true,
      'text-allow-overlap': true,
      'text-field': ['get', 'label'],
      'text-font': [...FONTS.bold],
      'text-size': 13,
      'symbol-sort-key': ['case', isSelected, 1, 0],
    },
    paint: {
      'icon-color': ['case', isSelected, color.accent, color.surface],
      'icon-halo-color': color.lineStrong,
      'icon-halo-width': 1,
      'text-color': ['case', isSelected, color.onAccent, color.accent],
    },
  };
};

/** Clusters first and prices on top. */
export const pinLayers = (theme: Theme, selectedId: string | undefined): PinLayer[] => [
  ...clusterLayers(theme),
  priceLayer(theme, selectedId),
];
