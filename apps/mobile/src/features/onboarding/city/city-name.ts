import type { City } from '@uplink/contracts';
import type { Locale } from '@uplink/i18n';

/** The name in the app's language, or the Kurdish one, with the language it is written in. */
export const cityName = ({ name }: City, locale: Locale) => {
  const text = name[locale];
  return text === undefined
    ? { text: name.ckb, language: 'ckb' as const }
    : { text, language: locale };
};
