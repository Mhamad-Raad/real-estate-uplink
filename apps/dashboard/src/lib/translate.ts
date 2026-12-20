import 'server-only';
import { createTranslator } from '@uplink/i18n/messages';
import { readPreferences } from './read-preferences';

/** The translate function for server components, in the language of this browser. */
export const getTranslate = async () => {
  const { locale } = await readPreferences();
  return createTranslator(locale).t;
};
