import { DEFAULT_LOCALE, isLocale, type Locale } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';

/** The language on screen now. */
export const useLocale = (): Locale => {
  const { language } = useTranslation().i18n;
  return isLocale(language) ? language : DEFAULT_LOCALE;
};
