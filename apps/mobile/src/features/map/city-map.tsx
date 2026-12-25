import { Camera, Map as MapLibreMap } from '@maplibre/maplibre-react-native';
import { useMemo, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';
import { ErrorState, LogoGridLoader } from '@/ui';
import type { City } from './cities';
import { MapAttribution } from './map-attribution';
import { createMapStyle } from './map-style';
import { MAX_ZOOM } from './pin-layers';
import { PinsSource } from './pins-source';
import type { PricePin } from './sample-pins';
import { useMapActions, type CityMapHandle, type OpenedCluster } from './use-map-actions';
import { useMapLoad } from './use-map-load';

const MIN_ZOOM = 9;

type CityMapProps = {
  readonly city: City;
  readonly pins: readonly PricePin[];
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string | undefined) => void;
  readonly onClusterOpen?: (opened: OpenedCluster) => void;
  readonly ref?: Ref<CityMapHandle>;
};

const CityMapView = ({ city, pins, selectedId, onSelect, onClusterOpen, ref }: CityMapProps) => {
  const { t } = useTranslation();
  const { color } = useTheme();
  const locale = useLocale();
  const { map, camera, source, onPinsPress } = useMapActions({ ref, onSelect, onClusterOpen });
  const load = useMapLoad();
  // The palette changes only with the mode, so the style is rebuilt only then or on a new language.
  const mapStyle = useMemo(() => createMapStyle(color, locale), [color, locale]);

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
        ref={map}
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
      {load.state === 'slow' && (
        <View style={[StyleSheet.absoluteFill, styles.centered, { backgroundColor: color.scrim }]}>
          <ErrorState onRetry={load.retry} />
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
