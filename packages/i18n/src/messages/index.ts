import { createInstance, type i18n } from 'i18next';
import { DEFAULT_LOCALE, type Locale } from '../locale.ts';
import { ar } from './ar.ts';
import { ckb } from './ckb.ts';
import { en } from './en.ts';

export const messages = { ckb, ar, en } as const satisfies Record<Locale, object>;

declare module 'i18next' {
  // i18next reads its types from this interface, so it cannot be a type alias.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof ckb };
  }
}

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
  return instance;
};
