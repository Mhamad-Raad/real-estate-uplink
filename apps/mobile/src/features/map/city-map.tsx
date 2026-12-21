import {
  Camera,
  Map as MapLibreMap,
  type CameraRef,
  type GeoJSONSourceRef,
  type PressEventWithFeatures,
} from '@maplibre/maplibre-react-native';
import { duration } from '@uplink/design-tokens';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type NativeSyntheticEvent } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';
import { ErrorState, LogoGridLoader } from '@/ui';
import type { City } from './cities';
import { MapAttribution } from './map-attribution';
import { createMapStyle } from './map-style';
import { CLUSTER_MAX_ZOOM, MAX_ZOOM } from './pin-layers';
import { PinsSource } from './pins-source';
import { clusterZoom, pressedFeature } from './pressed-feature';
import type { MapPin } from './sample-pins';

const MIN_ZOOM = 9;
/** Past the last cluster zoom every pin stands alone, so this zoom always opens a cluster. */
const OPENS_EVERY_CLUSTER = CLUSTER_MAX_ZOOM + 1;

type CityMapProps = {
  readonly city: City;
  readonly pins: readonly MapPin[];
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string | undefined) => void;
};

type LoadState = 'loading' | 'ready' | 'failed';

/** One city on our dark (or light) map, with clustered price pins. */
export const CityMap = ({ city, pins, selectedId, onSelect }: CityMapProps) => {
  const { color } = useTheme();
  const locale = useLocale();
  const isStill = useReducedMotion();
  const camera = useRef<CameraRef>(null);
  const source = useRef<GeoJSONSourceRef>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [attempt, setAttempt] = useState(0);
  // The palette changes only with the mode, so the style is rebuilt only then or on a new language.
  const mapStyle = useMemo(() => createMapStyle(color, locale), [color, locale]);

  const moveTo = (center: City['center'], zoom: number) => {
    if (isStill) camera.current?.jumpTo({ center, zoom });
    else camera.current?.easeTo({ center, zoom, duration: duration.slow });
  };

  useEffect(() => {
    camera.current?.jumpTo({ center: city.center, zoom: city.zoom });
  }, [city]);

  const onPinsPress = (event: NativeSyntheticEvent<PressEventWithFeatures>) => {
    event.stopPropagation();
    const pressed = pressedFeature(event.nativeEvent.features);
    if (pressed?.kind === 'pin') onSelect(pressed.id);
    if (pressed?.kind !== 'cluster') return;
    onSelect(undefined);
    const expansion = source.current?.getClusterExpansionZoom(pressed.clusterId);
    // Without an answer from the map, the cluster still opens.
    void (expansion ?? Promise.resolve(OPENS_EVERY_CLUSTER))
      .catch(() => OPENS_EVERY_CLUSTER)
      .then((zoom) => {
        moveTo(pressed.lngLat, clusterZoom(zoom, MAX_ZOOM));
      });
  };

  if (loadState === 'failed') {
    return (
      <View style={[styles.fill, styles.centered, { backgroundColor: color.bg }]}>
        <ErrorState
          onRetry={() => {
            setLoadState('loading');
            setAttempt(attempt + 1);
          }}
        />
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <MapLibreMap
        key={attempt}
        style={styles.fill}
        mapStyle={mapStyle}
        attribution={false}
        logo={false}
        compass={false}
        touchPitch={false}
        onPress={() => {
          onSelect(undefined);
        }}
        onDidFinishLoadingStyle={() => {
          setLoadState('ready');
        }}
        onDidFailLoadingMap={() => {
          setLoadState('failed');
        }}
        testID="city-map"
      >
        <Camera
          ref={camera}
          initialViewState={{ center: city.center, zoom: city.zoom }}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          maxBounds={city.bounds}
        />
        <PinsSource pins={pins} selectedId={selectedId} sourceRef={source} onPress={onPinsPress} />
      </MapLibreMap>
      {loadState === 'loading' && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centered]}>
          <LogoGridLoader />
        </View>
      )}
      <MapAttribution />
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
});
