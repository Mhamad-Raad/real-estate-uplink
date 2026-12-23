import type { I18nText, Locale } from '@uplink/contracts';

const written = (text: string | undefined) =>
  text !== undefined && text.trim() !== '' ? text : undefined;

/**
 * Sets one language of a text. An empty Arabic or English field means "not written yet" and is
 * left out; Kurdish is always there, and an empty one is caught by the contract.
 */
export const withText = (texts: I18nText, locale: Locale, text: string): I18nText => {
  const ar = written(locale === 'ar' ? text : texts.ar);
  const en = written(locale === 'en' ? text : texts.en);
  return {
    ckb: locale === 'ckb' ? text : texts.ckb,
    ...(ar !== undefined && { ar }),
    ...(en !== undefined && { en }),
  };
};
