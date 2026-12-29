import { minTouchTarget, radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { heroHeight } from '@/features/photo-flight';
import { haptics } from '@/lib/haptics';
import { AppText, Glass, LogoGrid } from '@/ui';

/** The big way into the 360° tour, over the hero photo. Tells how high on the screen it was pressed. */
export const WalkInsideButton = ({ onPress }: { readonly onPress: (y: number) => void }) => {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('listing.walkInside')}
      accessibilityHint={t('listing.walkInsideHint')}
      onPress={({ nativeEvent }) => {
        haptics.light();
        // A screen reader presses without a place on the screen.
        onPress(nativeEvent.pageY || heroHeight(width));
      }}
      testID="walk-inside"
      style={({ pressed }) => [styles.place, pressed && styles.pressed]}
    >
      <Glass level="pill" radius={radius.pill} hasText style={styles.pill}>
        <LogoGrid size={18} />
        <AppText variant="bodyStrong">{t('listing.walkInside')}</AppText>
      </Glass>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  place: { alignSelf: 'center', borderRadius: radius.pill },
  pressed: { opacity: 0.8 },
  pill: {
    minHeight: minTouchTarget + space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[6],
  },
});
