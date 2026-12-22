'use client';

import { DEFAULT_LOCALE, isLocale, type Locale } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';

/** The page's language, for picking text written in three languages and for the formatters. */
export const useLocale = (): Locale => {
  const { i18n } = useTranslation();
  return isLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE;
};
