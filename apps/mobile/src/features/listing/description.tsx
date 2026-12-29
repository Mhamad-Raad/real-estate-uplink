import { space } from '@uplink/design-tokens';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type TextLayoutEvent } from 'react-native';
import { AppText, Button } from '@/ui';

const COLLAPSED_LINES = 5;

/** The description, cut to a few lines with "Read more" only when it is longer than that. */
export const Description = ({ text }: { readonly text: string }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [isLong, setIsLong] = useState(false);
  const measure = ({ nativeEvent }: TextLayoutEvent) => {
    if (nativeEvent.lines.length > COLLAPSED_LINES) setIsLong(true);
  };
  return (
    <View style={styles.block}>
      {/* Measured once at full length, out of sight, so the cut is known before it is shown. */}
      {!isLong && (
        <AppText tone="text2" onTextLayout={measure} style={styles.measure} aria-hidden>
          {text}
        </AppText>
      )}
      <AppText tone="text2" numberOfLines={isOpen ? 0 : COLLAPSED_LINES}>
        {text}
      </AppText>
      {isLong && (
        <View style={styles.toggle}>
          <Button
            variant="ghost"
            label={t(isOpen ? 'listing.readLess' : 'listing.readMore')}
            onPress={() => {
              setIsOpen(!isOpen);
            }}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  block: { gap: space[1] },
  measure: { position: 'absolute', opacity: 0, start: 0, end: 0 },
  toggle: { alignSelf: 'flex-start' },
});
