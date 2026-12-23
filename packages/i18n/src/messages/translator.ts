import { createInstance, type i18n } from 'i18next';
import { DEFAULT_LOCALE, isLocale, type Locale } from '../locale.ts';
import { pluralForm, pluralForms } from '../plural-form.ts';
import type { ckb } from './ckb/index.ts';
import type { Words } from './index.ts';

declare module 'i18next' {
  // i18next reads its types from this interface, so it cannot be a type alias.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof ckb };
  }
}

type PluralRule = {
  readonly select: (count: number) => Intl.LDMLPluralRule;
  readonly resolvedOptions: () => { readonly pluralCategories: Intl.LDMLPluralRule[] };
};
type PluralServices = { readonly pluralResolver: { getRule: (code: string) => PluralRule } };

/** Makes i18next use our plural rules, so every phone picks the same words. */
const applyPluralRules = ({ pluralResolver }: PluralServices) => {
  pluralResolver.getRule = (code) => {
    const locale = isLocale(code) ? code : DEFAULT_LOCALE;
    return {
      select: (count) => pluralForm(count, locale),
      resolvedOptions: () => ({ pluralCategories: [...pluralForms(locale)] }),
    };
  };
};

/**
 * A ready-to-use translator from the words passed in. A web page passes only its own language, so
 * the other languages never reach the browser; `createTranslator` in `./index.ts` passes them all.
 */
export const createTranslatorFrom = (
  locale: Locale,
  resources: Partial<Record<Locale, Words>>,
): i18n => {
  const instance = createInstance();
  void instance.init({
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    initAsync: false,
    interpolation: { escapeValue: false },
    resources: Object.fromEntries(
      Object.entries(resources).map(([code, translation]) => [code, { translation }]),
    ),
  });
  applyPluralRules(instance.services);
  return instance;
};
