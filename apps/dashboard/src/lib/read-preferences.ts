import 'server-only';
import { cookies } from 'next/headers';
import { LOCALE_COOKIE, THEME_COOKIE, toLocale, toTheme } from './preferences';

/** The language and theme saved in this browser, or the defaults. */
export const readPreferences = async () => {
  const store = await cookies();
  return {
    locale: toLocale(store.get(LOCALE_COOKIE)?.value),
    theme: toTheme(store.get(THEME_COOKIE)?.value),
  };
};
