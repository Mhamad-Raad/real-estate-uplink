import type { Locale } from '../locale.ts';
import type { PluralFormOf } from '../plural-form.ts';

type Suffix = Intl.LDMLPluralRule;

/** Plural words come in the forms each language needs: Arabic has six, Kurdish and English two. */
type KeysIn<Key extends string, L extends Locale> = Key extends `${infer Base}_${Suffix}`
  ? Key extends `${Base}_other`
    ? `${Base}_${PluralFormOf<L>}`
    : never
  : Key;

/**
 * The shape another language must have, built from the Kurdish words: every key, nothing more,
 * and every plural form of that language. A missing or extra word fails the type check.
 */
export type LocaleMessages<Source, L extends Locale> = {
  readonly [Key in keyof Source & string as KeysIn<Key, L>]: Source[Key] extends string
    ? string
    : LocaleMessages<Source[Key], L>;
};
