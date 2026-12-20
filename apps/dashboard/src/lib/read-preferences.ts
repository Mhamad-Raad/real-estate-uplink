import 'server-only';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { LOCALE_COOKIE, THEME_COOKIE, toLocale, toTheme } from './preferences';

/** The language and theme saved in this browser, or the defaults. Read once per request. */
export const readPreferences = cache(async () => {
  const store = await cookies();
  return {
    locale: toLocale(store.get(LOCALE_COOKIE)?.value),
    theme: toTheme(store.get(THEME_COOKIE)?.value),
  };
});
