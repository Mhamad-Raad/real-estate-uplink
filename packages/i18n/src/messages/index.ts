import type { i18n } from 'i18next';
import type { Locale } from '../locale.ts';
import { ar } from './ar/index.ts';
import { ckb } from './ckb/index.ts';
import { en } from './en/index.ts';
import { createTranslatorFrom } from './translator.ts';

export const messages = { ckb, ar, en } as const satisfies Record<Locale, object>;

/** All the words of one language. */
export type Words = (typeof messages)[Locale];

/** Creates a ready-to-use translator. Messages are bundled, so nothing loads later. */
export const createTranslator = (locale: Locale): i18n => createTranslatorFrom(locale, messages);
