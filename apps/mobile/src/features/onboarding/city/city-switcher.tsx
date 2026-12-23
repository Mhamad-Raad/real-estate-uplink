import { useAppConfig } from '@uplink/api-client';
import { space } from '@uplink/design-tokens';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import { useLocale } from '@/lib/locale';
import { createStyles } from '@/lib/theme';
import { AppText, Icon, Skeleton } from '@/ui';
import { useCityId } from '../first-launch';
import { cityName } from './city-name';

type SwitcherSize = 'large' | 'compact';

type CitySwitcherProps = {
  /** `large` makes the city the screen's title, as on Home; `compact` fits in a title row. */
  readonly size?: SwitcherSize;
};

const LOOKS = {
  large: { variant: 'title1', chevron: 20, placeholder: { width: 140, height: 32 } },
  compact: { variant: 'title3', chevron: 16, placeholder: { width: 80, height: 20 } },
} as const satisfies Record<SwitcherSize, object>;

/**
 * The chosen city. Tapping it opens the city sheet. It shows a placeholder while the city list
 * loads, and the word "City" when the list cannot load.
 */
export const CitySwitcher = ({ size = 'compact' }: CitySwitcherProps) => {
  const look = LOOKS[size];
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const locale = useLocale();
  const cityId = useCityId();
  const { data, isPending } = useAppConfig();
  const city = data?.cities.find(({ id }) => id === cityId);
  const name = city === undefined ? undefined : cityName(city, locale);
  // A name only written in Kurdish is read alone, in a Kurdish voice; the hint says what it does.
  const spokenLabel =
    name === undefined
      ? { accessibilityLabel: t('cityPicker.change') }
      : name.language === locale
        ? { accessibilityLabel: t('cityPicker.current', { city: name.text }) }
        : { accessibilityLabel: name.text, accessibilityLanguage: name.language };
  return (
    <Pressable
      testID="city-switcher"
      accessibilityRole="button"
      {...spokenLabel}
      accessibilityHint={t('cityPicker.change')}
      hitSlop={space[2]}
      onPress={() => {
        router.push('/city-sheet');
      }}
      style={({ pressed }) => [styles.switcher, pressed && styles.pressed]}
    >
      {isPending && <Skeleton {...look.placeholder} />}
      {!isPending && (
        <AppText variant={look.variant} tone="accent" {...(name && { language: name.language })}>
          {name?.text ?? t('cities.label')}
        </AppText>
      )}
      <Icon name="chevronDown" tone="accent" size={look.chevron} />
    </Pressable>
  );
};

const useStyles = createStyles(() => ({
  switcher: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space[1],
  },
  pressed: { opacity: 0.7 },
}));
