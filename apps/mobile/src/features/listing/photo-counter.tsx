import { radius, space } from '@uplink/design-tokens';
import { formatNumber, isolateLtr } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText, Glass } from '@/ui';

type PhotoCounterProps = { readonly index: number; readonly total: number };

/** "2 / 6" on glass, always left to right. Screen readers hear "Photo 2 of 6". */
export const PhotoCounter = ({ index, total }: PhotoCounterProps) => {
  const { t } = useTranslation();
  const numbers = { current: formatNumber(index + 1), total: formatNumber(total) };
  return (
    <View
      accessible
      accessibilityLabel={t('listing.photoLabel', numbers)}
      accessibilityLiveRegion="polite"
      testID="photo-counter"
    >
      <Glass level="pill" radius={radius.pill} hasText style={styles.pill}>
        <AppText variant="caption">{isolateLtr(t('listing.photoCounter', numbers))}</AppText>
      </Glass>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: { justifyContent: 'center', minHeight: 32, paddingHorizontal: space[3] },
});
