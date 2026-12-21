import { radius, space } from '@uplink/design-tokens';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { AppText, Glass } from '@/ui';
import { useFrameRate } from './use-frame-rate';

/** For our team, to measure on a real phone. Only on the team screen. */
export const FrameRateMeter = () => {
  const { t } = useTranslation();
  const { fps, slowFrames } = useFrameRate();
  return (
    <Glass level="pill" radius={radius.chip} hasText style={styles.meter}>
      <AppText variant="caption" tone="text2" testID="map-frame-rate">
        {t('map.frameRate', { fps: formatNumber(fps), count: slowFrames })}
      </AppText>
    </Glass>
  );
};

const styles = StyleSheet.create({
  meter: { paddingHorizontal: space[3], paddingVertical: space[1] },
});
