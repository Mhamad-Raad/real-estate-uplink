import { radius, space } from '@uplink/design-tokens';
import { LOCALES, LOCALE_NAMES, type Locale } from '@uplink/i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { haptics } from '@/lib/haptics';
import { changeLocale } from '@/lib/locale';
import { createStyles } from '@/lib/theme';
import { AppText, Icon, LogoGridLoader, useToast } from '@/ui';

type LanguageListProps = {
  readonly selected: Locale | null;
  /** Settings asks first when the switch would lose a form; without it the language just changes. */
  readonly confirm?: (locale: Locale) => Promise<boolean>;
};

const alwaysYes = () => Promise.resolve(true);

/** One large button per language, each written in its own language. */
export const LanguageList = ({ selected, confirm = alwaysYes }: LanguageListProps) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const showToast = useToast();
  // A change can restart the app. Until then, further taps would only queue more restarts.
  const [changingTo, setChangingTo] = useState<Locale | null>(null);
  const choose = async (locale: Locale) => {
    haptics.selection();
    if (!(await confirm(locale))) return;
    setChangingTo(locale);
    await changeLocale(locale).catch(() => {
      showToast({ text: t('states.errorBody'), tone: 'error' });
    });
    setChangingTo(null);
  };
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {LOCALES.map((locale) => {
        const isSelected = locale === selected;
        const isBusy = changingTo !== null;
        return (
          <Pressable
            key={locale}
            testID={`language-${locale}`}
            accessibilityRole="radio"
            accessibilityState={{
              checked: isSelected,
              busy: changingTo === locale,
              disabled: isBusy,
            }}
            accessibilityLanguage={locale}
            disabled={isBusy}
            onPress={() => void choose(locale)}
            style={({ pressed }) => [
              styles.option,
              isSelected && styles.selected,
              (pressed || (isBusy && changingTo !== locale)) && styles.dimmed,
            ]}
          >
            <AppText variant="title2" language={locale} tone={isSelected ? 'onAccent' : 'text'}>
              {LOCALE_NAMES[locale]}
            </AppText>
            {changingTo === locale && <LogoGridLoader size={24} delay={0} />}
            {isSelected && changingTo === null && <Icon name="check" tone="onAccent" size={24} />}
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    paddingHorizontal: space[6],
    paddingVertical: space[4],
    borderRadius: radius.card,
    backgroundColor: color.surface2,
  },
  selected: { backgroundColor: color.accent },
  dimmed: { opacity: 0.7 },
}));
