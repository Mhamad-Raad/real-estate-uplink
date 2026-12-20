import { color, radius, space } from '@uplink/design-tokens';
import { LOCALES, LOCALE_NAMES, type Locale } from '@uplink/i18n';
import { Pressable, StyleSheet, View } from 'react-native';
import { changeLocale } from '@/lib/locale';
import { AppText } from '@/ui';

type LanguageListProps = { readonly selected: Locale | null };

/** One large button per language, each written in its own language. */
export const LanguageList = ({ selected }: LanguageListProps) => (
  <View style={styles.list} accessibilityRole="radiogroup">
    {LOCALES.map((locale) => {
      const isSelected = locale === selected;
      return (
        <Pressable
          key={locale}
          accessibilityRole="radio"
          accessibilityState={{ checked: isSelected }}
          accessibilityLanguage={locale}
          onPress={() => void changeLocale(locale)}
          style={({ pressed }) => [
            styles.option,
            isSelected && styles.selected,
            pressed && styles.pressed,
          ]}
        >
          <AppText variant="title2" language={locale} tone={isSelected ? 'onAccent' : 'text'}>
            {LOCALE_NAMES[locale]}
          </AppText>
        </Pressable>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  list: { gap: space[3] },
  option: {
    minHeight: space[18],
    justifyContent: 'center',
    paddingHorizontal: space[6],
    paddingVertical: space[4],
    borderRadius: radius.card,
    backgroundColor: color.surface2,
  },
  selected: { backgroundColor: color.accent },
  pressed: { opacity: 0.7 },
});
