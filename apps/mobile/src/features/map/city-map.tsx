import { Camera, Map as MapLibreMap } from '@maplibre/maplibre-react-native';
import { createMapStyle } from '@uplink/map-style';
import { useMemo, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';
import { ErrorState, LogoGridLoader } from '@/ui';
import { MapAttribution } from './map-attribution';
import { MAX_ZOOM } from './pin-layers';
import { PinsSource } from './pins-source';
import type { City, MapBounds, MapStart, PricePin } from './shapes';
import { useMapActions, type CityMapHandle, type OpenedCluster } from './use-map-actions';
import { useMapLoad } from './use-map-load';

const MIN_ZOOM = 9;

type CityMapProps = {
  readonly city: City;
  readonly pins: readonly PricePin[];
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string | undefined) => void;
  readonly onClusterOpen?: (opened: OpenedCluster) => void;
  /** Opens here and not on the whole city. Read once, when the map opens. */
  readonly start?: MapStart | undefined;
  /** What the map shows after each move, by hand or by itself (as after a tap on a cluster). */
  readonly onMove?: (shown: MapBounds, isByHand: boolean) => void;
  /** The map is thrown away to start again, so where it was no longer counts. */
  readonly onRestart?: () => void;
  readonly ref?: Ref<CityMapHandle>;
};

const CityMapView = ({
  city,
  pins,
  selectedId,
  onSelect,
  onClusterOpen,
  start = city,
  onMove,
  onRestart,
  ref,
}: CityMapProps) => {
  const { t } = useTranslation();
  const { color } = useTheme();
  const locale = useLocale();
  const { map, camera, source, onPinsPress, onMapPress } = useMapActions({
    ref,
    pins,
    selectedId,
    onSelect,
    onClusterOpen,
  });
  const load = useMapLoad();
  // The palette changes only with the mode, so the style is rebuilt only then or on a new language.
  const mapStyle = useMemo(() => createMapStyle(color, locale), [color, locale]);

  const retry = () => {
    load.retry();
    onRestart?.();
  };

  if (load.state === 'failed') {
    return (
      <View style={[styles.fill, styles.centered, { backgroundColor: color.bg }]}>
        <ErrorState onRetry={retry} />
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <MapLibreMap
        key={load.attempt}
        ref={map}
        style={styles.fill}
        accessibilityLabel={t('map.title')}
        mapStyle={mapStyle}
        // With a surface view, a page opened over the map has a black strip at the bottom on Android.
        androidView="texture"
        attribution={false}
        logo={false}
        compass={false}
        touchPitch={false}
        onPress={onMapPress}
        onRegionDidChange={({ nativeEvent: { bounds, userInteraction } }) => {
          onMove?.(bounds, userInteraction);
        }}
        onDidFinishRenderingMapFully={load.onDrawn}
        onDidFailLoadingMap={() => {
          load.onFailed();
          onRestart?.();
        }}
        testID="city-map"
      >
        <Camera
          ref={camera}
          initialViewState={{ center: start.center, zoom: start.zoom }}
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
      {load.state === 'slow' && (
        <View style={[StyleSheet.absoluteFill, styles.centered, { backgroundColor: color.scrim }]}>
          <ErrorState onRetry={retry} />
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
