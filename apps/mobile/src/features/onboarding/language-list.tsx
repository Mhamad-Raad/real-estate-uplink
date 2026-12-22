import { radius, space } from '@uplink/design-tokens';
import { LOCALES, LOCALE_NAMES, type Locale } from '@uplink/i18n';
import { Pressable, View } from 'react-native';
import { changeLocale } from '@/lib/locale';
import { AppText } from '@/ui';
import { createStyles } from '@/lib/theme';

type LanguageListProps = {
  readonly selected: Locale | null;
  /** Settings asks first when the switch would lose a form; by default the language changes. */
  readonly onSelect?: (locale: Locale) => void;
};

const switchTo = (locale: Locale) => {
  void changeLocale(locale);
};

/** One large button per language, each written in its own language. */
export const LanguageList = ({ selected, onSelect = switchTo }: LanguageListProps) => {
  const styles = useStyles();
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {LOCALES.map((locale) => {
        const isSelected = locale === selected;
        return (
          <Pressable
            key={locale}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            accessibilityLanguage={locale}
            onPress={() => {
              onSelect(locale);
            }}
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
};

const useStyles = createStyles(({ color }) => ({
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
}));
