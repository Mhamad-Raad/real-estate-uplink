import { radius, screenPadding, space } from '@uplink/design-tokens';
import { useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Glass, IconButton, OfflineBanner, SegmentedControl } from '@/ui';
import { CITIES, CITY_IDS, type CityId } from './cities';
import { CityMap } from './city-map';
import { FrameRateMeter } from './frame-rate/frame-rate-meter';
import { MapSpikeControls, type ClusterReadout } from './map-spike-controls';
import { PinCard } from './pin-card';
import { samplePins } from './sample-pins';
import type { CityMapHandle } from './use-map-actions';

/** Spike C: our map style, both cities and 500 clustered pins each. Team builds only. */
export const MapSpikeScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [cityId, setCityId] = useState<CityId>('slemani');
  const [selectedId, setSelectedId] = useState<string>();
  const [readout, setReadout] = useState<ClusterReadout>(null);
  const map = useRef<CityMapHandle>(null);
  const pins = useMemo(() => samplePins(cityId), [cityId]);
  const selected = pins.find((pin) => pin.id === selectedId);
  return (
    <View style={styles.screen}>
      <CityMap
        ref={map}
        city={CITIES[cityId]}
        pins={pins}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onClusterOpen={setReadout}
      />
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + space[2] }]}>
        <View pointerEvents="box-none" style={styles.row}>
          <IconButton
            icon="back"
            label={t('actions.back')}
            surface="glass"
            onPress={() => {
              router.back();
            }}
            testID="map-back"
          />
          <Glass level="bar" radius={space[4]} style={styles.switch}>
            <SegmentedControl
              label={t('cities.label')}
              options={CITY_IDS.map((id) => ({ value: id, label: t(`cities.${id}`) }))}
              value={cityId}
              onChange={(id) => {
                setSelectedId(undefined);
                setReadout(null);
                setCityId(id);
              }}
            />
          </Glass>
        </View>
        <View pointerEvents="box-none" style={styles.row}>
          <FrameRateMeter />
          <Glass level="pill" radius={radius.chip} hasText style={styles.pill}>
            <AppText variant="caption" tone="text2">
              {t('units.houses', { count: pins.length })}
            </AppText>
          </Glass>
        </View>
        <MapSpikeControls
          map={map}
          pin={pins[0]}
          readout={readout}
          onNoCluster={() => {
            setReadout('none');
          }}
        />
        <OfflineBanner />
      </View>
      {selected && (
        <View
          pointerEvents="box-none"
          style={[styles.bottom, { paddingBottom: insets.bottom + space[10] }]}
        >
          <PinCard
            pin={selected}
            onClose={() => {
              setSelectedId(undefined);
            }}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { position: 'absolute', top: 0, start: 0, end: 0, gap: space[2], padding: screenPadding },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  switch: { flex: 1 },
  pill: { paddingHorizontal: space[3], paddingVertical: space[1] },
  bottom: { position: 'absolute', bottom: 0, start: 0, end: 0, paddingHorizontal: screenPadding },
});
