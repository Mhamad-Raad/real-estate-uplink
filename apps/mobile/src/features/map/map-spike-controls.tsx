import { radius, space } from '@uplink/design-tokens';
import { formatNumber } from '@uplink/i18n';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip, Glass } from '@/ui';
import type { MapPin } from './sample-pins';
import type { CityMapHandle, OpenedCluster } from './use-map-actions';

/** What the last cluster opening did: the cluster, `none` when nothing could be opened, or nothing yet. */
export type ClusterReadout = OpenedCluster | 'none' | null;

type MapSpikeControlsProps = {
  readonly map: RefObject<CityMapHandle | null>;
  /** The house "Open a house" shows. Fixed by the seeded data, so every run opens the same one. */
  readonly pin: MapPin | undefined;
  readonly readout: ClusterReadout;
  readonly onNoCluster: () => void;
};

/**
 * Team controls that open a cluster or a house the way a tap does. The pins are drawn by the
 * map and cannot be found by a test, so the flow uses these instead.
 */
export const MapSpikeControls = ({ map, pin, readout, onNoCluster }: MapSpikeControlsProps) => {
  const { t } = useTranslation();
  const text =
    readout === 'none'
      ? t('map.noCluster')
      : readout &&
        t('map.clusterOpened', {
          houses: t('units.houses', { count: readout.count }),
          zoom: formatNumber(readout.zoom),
        });
  return (
    <View pointerEvents="box-none" style={styles.controls}>
      <View pointerEvents="box-none" style={styles.row}>
        <Chip
          label={t('map.openCluster')}
          isActive={false}
          testID="map-open-cluster"
          onPress={() => {
            // A cluster that opens reports itself through the map; only "none" is left to show.
            void map.current?.openLargestCluster().then((result) => {
              if (result === 'none') onNoCluster();
            }, onNoCluster);
          }}
        />
        {pin && (
          <Chip
            label={t('map.openPin')}
            isActive={false}
            testID="map-open-pin"
            onPress={() => {
              map.current?.showPin(pin);
            }}
          />
        )}
      </View>
      {text !== null && (
        <Glass level="pill" radius={radius.chip} hasText style={styles.pill}>
          <AppText variant="caption" tone="text2" testID="map-cluster-readout">
            {text}
          </AppText>
        </Glass>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  controls: { gap: space[2], alignItems: 'flex-start' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  pill: { paddingHorizontal: space[3], paddingVertical: space[1] },
});
