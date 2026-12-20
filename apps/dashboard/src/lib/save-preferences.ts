'use server';

import { isLocale } from '@uplink/i18n';
import { cookies } from 'next/headers';
import { isTheme, LOCALE_COOKIE, PREFERENCE_MAX_AGE, THEME_COOKIE } from './preferences';

// Only the server reads these cookies.
const OPTIONS = {
  maxAge: PREFERENCE_MAX_AGE,
  sameSite: 'lax',
  path: '/',
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
} as const;

// Anyone can call a server function, so each one checks its input.
export const saveLocale = async (locale: unknown) => {
  if (!isLocale(locale)) throw new Error('Unknown language');
  (await cookies()).set(LOCALE_COOKIE, locale, OPTIONS);
};

export const saveTheme = async (theme: unknown) => {
  if (!isTheme(theme)) throw new Error('Unknown theme');
  (await cookies()).set(THEME_COOKIE, theme, OPTIONS);
};
