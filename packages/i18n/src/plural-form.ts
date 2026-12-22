import type { Locale } from './locale.ts';

const PLURAL_FORMS = {
  ckb: ['one', 'other'],
  ar: ['zero', 'one', 'two', 'few', 'many', 'other'],
  en: ['one', 'other'],
} as const satisfies Record<Locale, readonly Intl.LDMLPluralRule[]>;

const arabicForm = (count: number): Intl.LDMLPluralRule => {
  if (count === 0) return 'zero';
  if (count === 1) return 'one';
  if (count === 2) return 'two';
  const lastTwo = count % 100;
  if (lastTwo >= 3 && lastTwo <= 10) return 'few';
  if (lastTwo >= 11) return 'many';
  return 'other';
};

/** The plural forms a language has, as a type. */
export type PluralFormOf<L extends Locale> = (typeof PLURAL_FORMS)[L][number];

export const pluralForms = (locale: Locale): readonly Intl.LDMLPluralRule[] => PLURAL_FORMS[locale];

/**
 * Which plural form a whole number takes. Phones do not all have `Intl.PluralRules`, and without it
 * Arabic falls back to the wrong word.
 */
export const pluralForm = (count: number, locale: Locale): Intl.LDMLPluralRule =>
  locale === 'ar' ? arabicForm(count) : count === 1 ? 'one' : 'other';
