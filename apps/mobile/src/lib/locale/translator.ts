import { matchLocale } from '@uplink/i18n';
import { createTranslator } from '@uplink/i18n/messages';
import { getLocales } from 'expo-localization';
import { readStoredLocale } from './stored-locale';

const deviceLocale = () => matchLocale(getLocales().map(({ languageTag }) => languageTag));

export const translator = createTranslator(readStoredLocale() ?? deviceLocale());
