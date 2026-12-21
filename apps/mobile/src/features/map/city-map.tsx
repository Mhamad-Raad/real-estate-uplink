import {
  Camera,
  Map as MapLibreMap,
  type CameraRef,
  type GeoJSONSourceRef,
  type PressEventWithFeatures,
} from '@maplibre/maplibre-react-native';
import { duration } from '@uplink/design-tokens';
import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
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
import { useMapLoad } from './use-map-load';

const MIN_ZOOM = 9;
/** Past the last cluster zoom every pin stands alone, so this zoom always opens a cluster. */
const OPENS_EVERY_CLUSTER = CLUSTER_MAX_ZOOM + 1;

type CityMapProps = {
  readonly city: City;
  readonly pins: readonly MapPin[];
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string | undefined) => void;
};

const CityMapView = ({ city, pins, selectedId, onSelect }: CityMapProps) => {
  const { t } = useTranslation();
  const { color } = useTheme();
  const locale = useLocale();
  const isStill = useReducedMotion();
  const camera = useRef<CameraRef>(null);
  const source = useRef<GeoJSONSourceRef>(null);
  const load = useMapLoad();
  // The palette changes only with the mode, so the style is rebuilt only then or on a new language.
  const mapStyle = useMemo(() => createMapStyle(color, locale), [color, locale]);

  const moveTo = (center: City['center'], zoom: number) => {
    if (isStill) camera.current?.jumpTo({ center, zoom });
    else camera.current?.easeTo({ center, zoom, duration: duration.slow });
  };

  const onPinsPress = (event: NativeSyntheticEvent<PressEventWithFeatures>) => {
    const pressed = pressedFeature(event.nativeEvent.features);
    // A tap on nothing readable falls through to the map, which clears the selection.
    if (pressed) event.stopPropagation();
    if (pressed?.kind === 'pin') onSelect(pressed.id);
    if (pressed?.kind !== 'cluster') return;
    onSelect(undefined);
    const expansion = source.current?.getClusterExpansionZoom(pressed.clusterId);
    // Without an answer from the map the cluster still opens. A move for a city that is no
    // longer shown goes nowhere: its camera is gone.
    void (expansion ?? Promise.resolve(OPENS_EVERY_CLUSTER))
      .catch(() => OPENS_EVERY_CLUSTER)
      .then((zoom) => {
        moveTo(pressed.lngLat, clusterZoom(zoom, MAX_ZOOM));
      });
  };

  if (load.state === 'failed') {
    return (
      <View style={[styles.fill, styles.centered, { backgroundColor: color.bg }]}>
        <ErrorState onRetry={load.retry} />
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <MapLibreMap
        key={load.attempt}
        style={styles.fill}
        accessibilityLabel={t('map.title')}
        mapStyle={mapStyle}
        attribution={false}
        logo={false}
        compass={false}
        touchPitch={false}
        onPress={() => {
          onSelect(undefined);
        }}
        onDidFinishRenderingMapFully={load.onDrawn}
        onDidFailLoadingMap={load.onFailed}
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
      {load.state === 'loading' && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centered]}>
          <LogoGridLoader />
        </View>
      )}
      <MapAttribution />
    </View>
  );
};

/**
 * One city on our map, with clustered price pins. Each city gets a fresh map, so its start
 * position and pan limits apply together.
 */
export const CityMap = (props: CityMapProps) => <CityMapView key={props.city.id} {...props} />;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
});
