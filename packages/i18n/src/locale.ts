import { type Locale, localeSchema } from '@uplink/contracts';

export type { Locale } from '@uplink/contracts';
export const LOCALES = localeSchema.options;
export const DEFAULT_LOCALE: Locale = 'ckb';

/** Each language in its own words, for the language picker. */
export const LOCALE_NAMES: Record<Locale, string> = { ckb: 'کوردی', ar: 'عربي', en: 'English' };

const DIRECTIONS: Record<Locale, 'rtl' | 'ltr'> = { ckb: 'rtl', ar: 'rtl', en: 'ltr' };

export const directionOf = (locale: Locale) => DIRECTIONS[locale];

export const isLocale = (value: unknown): value is Locale =>
  LOCALES.some((locale) => locale === value);

/** Picks the first supported language from a device's list, such as ["ar-IQ", "en-US"]. */
export const matchLocale = (tags: readonly string[]): Locale => {
  for (const tag of tags) {
    const language = tag.toLowerCase().split(/[-_]/)[0];
    // Phones report Kurdish as "ku" when they do not tell its dialects apart.
    if (language === 'ku') return 'ckb';
    if (isLocale(language)) return language;
  }
  return DEFAULT_LOCALE;
};
