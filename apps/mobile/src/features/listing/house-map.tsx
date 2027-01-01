import { Camera, GeoJSONSource, Layer, Map as MapLibreMap } from '@maplibre/maplibre-react-native';
import type { PublicLocation } from '@uplink/contracts';
import { radius, space } from '@uplink/design-tokens';
import { createMapStyle } from '@uplink/map-style';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { createStyles, useTheme } from '@/lib/theme';
import { AppText, Button, useToast } from '@/ui';
import { circlePolygon } from './circle-polygon';

const HEIGHT = 200;
/** At about 36° north, 13.7 shows the whole 600 m circle inside the 200 pt frame. */
const ZOOM = { exact: 15, approximate: 13.7 } as const;
const COPYRIGHT = 'https://www.openstreetmap.org/copyright';

const placeShape = (location: PublicLocation): GeoJSON.Feature => ({
  type: 'Feature',
  properties: {},
  geometry:
    location.precision === 'exact'
      ? { type: 'Point', coordinates: [location.point.lng, location.point.lat] }
      : circlePolygon(location.point, location.radiusM),
});

/** The licences ask for the line next to the map; it opens their copyright page. */
const Attribution = () => {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={t('map.attributionHint')}
      hitSlop={space[4]}
      onPress={() => {
        Linking.openURL(COPYRIGHT).catch(() => {
          toast({ text: t('states.errorTitle'), tone: 'error' });
        });
      }}
    >
      <AppText variant="caption" tone="text3" language="en">
        {t('map.attribution')}
      </AppText>
    </Pressable>
  );
};

const PlaceLayers = ({ location }: { readonly location: PublicLocation }) => {
  const { color } = useTheme();
  const shape = useMemo(() => placeShape(location), [location]);
  return (
    <GeoJSONSource id="house-place" data={shape}>
      {location.precision === 'exact' ? (
        <Layer
          id="house-pin"
          type="circle"
          paint={{
            'circle-radius': 9,
            'circle-color': color.accent,
            'circle-stroke-width': 3,
            'circle-stroke-color': color.bg,
          }}
        />
      ) : (
        <>
          <Layer
            id="house-area"
            type="fill"
            paint={{ 'fill-color': color.accent, 'fill-opacity': 0.18 }}
          />
          <Layer
            id="house-area-edge"
            type="line"
            paint={{ 'line-color': color.accent, 'line-width': 2, 'line-opacity': 0.6 }}
          />
        </>
      )}
    </GeoJSONSource>
  );
};

/** No gestures at all: the map only shows where the house is, and the page scrolls over it. */
const StillMap = ({
  location,
  onFailed,
}: {
  readonly location: PublicLocation;
  readonly onFailed: () => void;
}) => {
  const { color } = useTheme();
  const locale = useLocale();
  // The palette changes only with the mode, so the style is rebuilt only then or on a new language.
  const mapStyle = useMemo(() => createMapStyle(color, locale), [color, locale]);
  const { lng, lat } = location.point;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <MapLibreMap
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        // A texture view clips to the rounded frame and scrolls with the page on Android.
        androidView="texture"
        attribution={false}
        logo={false}
        compass={false}
        dragPan={false}
        touchZoom={false}
        doubleTapZoom={false}
        doubleTapHoldZoom={false}
        touchRotate={false}
        touchPitch={false}
        onDidFailLoadingMap={onFailed}
        testID="house-map"
      >
        <Camera initialViewState={{ center: [lng, lat], zoom: ZOOM[location.precision] }} />
        <PlaceLayers location={location} />
      </MapLibreMap>
    </View>
  );
};

type HouseMapProps = { readonly location: PublicLocation; readonly areaName: string };

/** The public point: a pin when the place is shown, a soft 300 m circle when it is hidden. */
export const HouseMap = ({ location, areaName }: HouseMapProps) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const [isFailed, setIsFailed] = useState(false);
  return (
    <View style={styles.block}>
      <View
        style={styles.frame}
        // While the map shows, it is one stop; after a failure the retry must stay reachable.
        accessible={!isFailed}
        accessibilityLabel={t('listing.mapLabel', { area: areaName })}
      >
        {isFailed ? (
          <View style={styles.failed}>
            <AppText tone="text3">{t('listing.mapFailed')}</AppText>
            <Button
              variant="secondary"
              label={t('actions.retry')}
              onPress={() => {
                setIsFailed(false);
                setAttempt(attempt + 1);
              }}
            />
          </View>
        ) : (
          <StillMap
            key={attempt}
            location={location}
            onFailed={() => {
              setIsFailed(true);
            }}
          />
        )}
      </View>
      {location.precision === 'approximate' && (
        <AppText variant="caption" tone="text3">
          {t('listing.approximate')}
        </AppText>
      )}
      <Attribution />
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  block: { gap: space[2] },
  frame: {
    height: HEIGHT,
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: color.surface2,
  },
  failed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3] },
}));
