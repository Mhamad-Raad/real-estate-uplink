import type { LocationPrecision } from '@uplink/contracts';
import { formatMoneyShort, type Locale } from '@uplink/i18n';
import type { PricePin } from './shapes';
import { softCircleRadius } from './soft-circle';

/**
 * What each point on the map carries. The map draws `label`, or the soft circle when the place is
 * only approximate; a tap reads `id`.
 */
export type PinProperties = {
  readonly id: string;
  readonly label: string;
  readonly precision: LocationPrecision;
  /** Of the soft circle, in points at `TRUE_SIZE_ZOOM`. */
  readonly radius: number;
};

const DIRECTION_MARKS = /[\u2066-\u2069]/g;

/**
 * The map lays out each label's direction itself. The isolation marks our formatters add for
 * app text have no glyphs in the map fonts, so they are taken out.
 */
export const mapLabel = (text: string) => text.replace(DIRECTION_MARKS, '');

export const pinFeatures = (
  pins: readonly PricePin[],
  locale: Locale,
): GeoJSON.FeatureCollection<GeoJSON.Point, PinProperties> => ({
  type: 'FeatureCollection',
  features: pins.map(({ id, lngLat, precision, price }) => ({
    type: 'Feature',
    id,
    geometry: { type: 'Point', coordinates: [...lngLat] },
    properties: {
      id,
      label: mapLabel(formatMoneyShort(price, locale)),
      precision,
      radius: softCircleRadius(lngLat),
    },
  })),
});
