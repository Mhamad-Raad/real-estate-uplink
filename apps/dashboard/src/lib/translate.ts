import 'server-only';
import { createTranslator } from '@uplink/i18n/messages';
import { cache } from 'react';
import { readPreferences } from './read-preferences';

/** The translate function for server components, in this browser's language. Built once per request. */
export const getTranslate = cache(async () => {
  const { locale } = await readPreferences();
  return createTranslator(locale).t;
});
