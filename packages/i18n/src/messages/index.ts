import { createInstance, type i18n } from 'i18next';
import { DEFAULT_LOCALE, isLocale, type Locale } from '../locale.ts';
import { pluralForm, pluralForms } from '../plural-form.ts';
import { ar } from './ar/index.ts';
import type { Composed } from './compose.ts';
import { ckb, type ckbParts } from './ckb/index.ts';
import { en } from './en/index.ts';

export const messages = { ckb, ar, en } as const satisfies Record<Locale, object>;

/** Every word of both apps. */
export type AllWords = typeof ckb;
type Parts = typeof ckbParts;
type DashboardPart = Extract<keyof Parts, `dashboard${string}`>;

/** The shared word groups the dashboard shows; add one here when a dashboard screen needs it. */
type SharedWithDashboard =
  | 'app'
  | 'states'
  | 'actions'
  | 'status'
  | 'types'
  | 'deal'
  | 'card'
  | 'phone'
  | 'price'
  | 'language'
  | 'appearance';

/**
 * The words each app types its keys against. One union of every key in both apps is too large for
 * the type checker (TS2589), so each app declares only its own: the phone app leaves the dashboard
 * out, the dashboard keeps its own words and the shared groups it shows. Run time loads every word.
 */
export type AppWords = Composed<Omit<Parts, DashboardPart>>;
export type DashboardWords = Pick<
  AllWords,
  keyof Composed<Pick<Parts, DashboardPart>> | SharedWithDashboard
>;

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
