import type { Scheme } from '@uplink/design-tokens';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@uplink/i18n';

export const LOCALE_COOKIE = 'locale';
export const THEME_COOKIE = 'theme';
/** One year, in seconds. */
export const PREFERENCE_MAX_AGE = 60 * 60 * 24 * 365;

/** The dashboard opens dark. */
export const DEFAULT_THEME: Scheme = 'dark';
export const THEMES = ['dark', 'light'] as const satisfies readonly Scheme[];

export const isTheme = (value: unknown): value is Scheme => THEMES.some((theme) => theme === value);

export const toLocale = (value: string | undefined): Locale =>
  isLocale(value) ? value : DEFAULT_LOCALE;

export const toTheme = (value: string | undefined): Scheme =>
  isTheme(value) ? value : DEFAULT_THEME;
