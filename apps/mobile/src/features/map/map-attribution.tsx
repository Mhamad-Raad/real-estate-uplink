import { radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Glass, useToast } from '@/ui';

const COPYRIGHT = 'https://www.openstreetmap.org/copyright';

/** The map data licences ask for this line to stay visible on the map. */
export const MapAttribution = () => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const openCopyright = () => {
    Linking.openURL(COPYRIGHT).catch(() => {
      toast({ text: t('states.errorTitle'), tone: 'error' });
    });
  };
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={t('map.attributionHint')}
      onPress={openCopyright}
      // The line is small so it hides little of the map; the touch area is still 44 pt.
      hitSlop={space[3]}
      style={[styles.place, { bottom: insets.bottom + space[1] }]}
    >
      <Glass level="pill" radius={radius.chip} hasText style={styles.pill}>
        <AppText variant="caption" tone="text2" language="en">
          {t('map.attribution')}
        </AppText>
      </Glass>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  place: { position: 'absolute', start: space[2], maxWidth: '90%' },
  pill: { paddingHorizontal: space[2], paddingVertical: space[1] },
});
