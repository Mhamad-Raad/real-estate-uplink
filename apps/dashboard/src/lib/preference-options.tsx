import { LOCALE_NAMES, LOCALES } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { THEMES } from './preferences';

/** Each language in its own words, marked with its language so it gets the right font and voice. */
export const LANGUAGE_OPTIONS = LOCALES.map((value) => ({
  value,
  label: <span lang={value}>{LOCALE_NAMES[value]}</span>,
}));

/** The themes, named in the page's language. */
export const useThemeOptions = () => {
  const { t } = useTranslation();
  return THEMES.map((value) => ({ value, label: t(`appearance.${value}`) }));
};
