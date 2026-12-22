import { z } from 'zod';

/** The app languages. They match `LOCALES` in `@uplink/i18n`. */
export const localeSchema = z.enum(['ckb', 'ar', 'en']);
export type Locale = z.infer<typeof localeSchema>;

/*
 * Text is shown to people, so control characters (other than line breaks and tabs in paragraphs,
 * which pasted text has), line and paragraph separators in one line, broken surrogate pairs and
 * direction overrides, which can make text read differently from what it is, are refused.
 */
const UNSAFE_IN_LINE = /\p{Cc}|\p{Cs}|[\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
const UNSAFE_IN_PARAGRAPH = /[^\P{Cc}\n\t]|\p{Cs}|[\u202a-\u202e\u2066-\u2069]/u;

/** One line of text people typed: trimmed, printable, with a length limit. */
export const lineSchema = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((text) => !UNSAFE_IN_LINE.test(text), 'Text holds characters that cannot be shown.');

/** Text that may hold line breaks, such as a description or a note. */
export const paragraphSchema = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (text) => !UNSAFE_IN_PARAGRAPH.test(text),
      'Text holds characters that cannot be shown.',
    );

/**
 * Text in the three languages. Kurdish is required, as the default; the apps fall back to it when
 * Arabic or English is missing.
 */
const i18nTextSchema = (text: z.ZodType<string>) =>
  z.strictObject({ ckb: text, ar: text.optional(), en: text.optional() });

export const i18nLineSchema = (max: number) => i18nTextSchema(lineSchema(max));
export const i18nParagraphSchema = (max: number) => i18nTextSchema(paragraphSchema(max));

export type I18nText = {
  readonly ckb: string;
  readonly ar?: string | undefined;
  readonly en?: string | undefined;
};

/** The text in the given language, or in Kurdish when it has not been written yet. */
export const pickText = (text: I18nText, locale: Locale): string => text[locale] ?? text.ckb;
