import { minTouchTarget, radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { haptics } from '@/lib/haptics';
import { AppText, Glass, Icon } from '@/ui';

type SearchAreaButtonProps = { readonly onPress: () => void };

/** Floats at the top of a map that was moved, and looks for houses in what it shows now. */
export const SearchAreaButton = ({ onPress }: SearchAreaButtonProps) => {
  const { t } = useTranslation();
  return (
    <View pointerEvents="box-none" style={styles.place}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          haptics.selection();
          onPress();
        }}
        style={({ pressed }) => pressed && styles.pressed}
        testID="map-search-area"
      >
        <Glass level="pill" radius={radius.pill} hasText style={styles.pill}>
          <Icon name="search" size={16} tone="accent" />
          <AppText variant="bodyStrong" style={styles.label}>
            {t('search.searchArea')}
          </AppText>
        </Glass>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    top: space[3],
    start: space[4],
    end: space[4],
    alignItems: 'center',
  },
  pressed: { opacity: 0.7 },
  pill: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  label: { flexShrink: 1 },
});
