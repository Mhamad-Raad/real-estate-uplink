'use client';

import { DEFAULT_LOCALE, isLocale, type Locale } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';

/** The language the page is drawn in, for the number and date formatters. */
export const useLocale = (): Locale => {
  const { i18n } = useTranslation();
  return isLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE;
};
