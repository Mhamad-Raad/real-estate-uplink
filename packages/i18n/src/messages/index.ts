import type { i18n } from 'i18next';
import type { Locale } from '../locale.ts';
import { ar } from './ar/index.ts';
import type { Composed } from './compose.ts';
import { ckb, type ckbParts } from './ckb/index.ts';
import { en } from './en/index.ts';
import { createTranslatorFrom } from './translator.ts';

export const messages = { ckb, ar, en } as const satisfies Record<Locale, object>;

/** All the words of one language: what a translator is built from. */
export type Words = (typeof messages)[Locale];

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

/** Creates a ready-to-use translator. Messages are bundled, so nothing loads later. */
export const createTranslator = (locale: Locale): i18n => createTranslatorFrom(locale, messages);
