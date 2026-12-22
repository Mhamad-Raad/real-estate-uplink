import { createInstance, type i18n } from 'i18next';
import { DEFAULT_LOCALE, isLocale, type Locale } from '../locale.ts';
import { pluralForm, pluralForms } from '../plural-form.ts';
import { ar } from './ar/index.ts';
import { ckb } from './ckb/index.ts';
import { en } from './en/index.ts';

export const messages = { ckb, ar, en } as const satisfies Record<Locale, object>;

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

/** Creates a ready-to-use translator. Messages are bundled, so nothing loads later. */
export const createTranslator = (locale: Locale): i18n => {
  const instance = createInstance();
  void instance.init({
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    initAsync: false,
    interpolation: { escapeValue: false },
    resources: {
      ckb: { translation: ckb },
      ar: { translation: ar },
      en: { translation: en },
    },
  });
  applyPluralRules(instance.services);
  return instance;
};
