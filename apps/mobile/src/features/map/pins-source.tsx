import {
  GeoJSONSource,
  Images,
  Layer,
  type GeoJSONSourceRef,
  type PressEventWithFeatures,
} from '@maplibre/maplibre-react-native';
import type { Ref } from 'react';
import { useMemo } from 'react';
import type { NativeSyntheticEvent } from 'react-native';
import { useLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';
import pricePin from '../../../assets/map/price-pin.png';
import { pinFeatures } from './pin-features';
import { CLUSTER_MAX_ZOOM, CLUSTER_RADIUS, PIN_IMAGE, PIN_SOURCE, pinLayers } from './pin-layers';
import type { PricePin } from './sample-pins';

const IMAGES = { [PIN_IMAGE]: { source: pricePin, sdf: true } };

type PinsSourceProps = {
  readonly pins: readonly PricePin[];
  readonly selectedId: string | undefined;
  readonly sourceRef: Ref<GeoJSONSourceRef>;
  readonly onPress: (event: NativeSyntheticEvent<PressEventWithFeatures>) => void;
};

/**
 * All pins in one clustered source, drawn by the map itself. No view per pin, so hundreds of
 * them cost about as much as a few.
 */
export const PinsSource = ({ pins, selectedId, sourceRef, onPress }: PinsSourceProps) => {
  const theme = useTheme();
  const locale = useLocale();
  const data = useMemo(() => pinFeatures(pins, locale), [pins, locale]);
  const layers = useMemo(() => pinLayers(theme, selectedId), [theme, selectedId]);
  return (
    <>
      <Images images={IMAGES} />
      <GeoJSONSource
        id={PIN_SOURCE}
        ref={sourceRef}
        data={data}
        cluster
        clusterRadius={CLUSTER_RADIUS}
        clusterMaxZoom={CLUSTER_MAX_ZOOM}
        onPress={onPress}
      >
        {layers.map((layer) => (
          <Layer key={layer.id} {...layer} />
        ))}
      </GeoJSONSource>
    </>
  );
};
