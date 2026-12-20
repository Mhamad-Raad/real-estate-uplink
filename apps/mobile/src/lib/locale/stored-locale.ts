import { isLocale, type Locale } from '@uplink/i18n';
import { useMMKVString } from 'react-native-mmkv';
import { storage } from '../storage';

const KEY = 'locale';

const toLocale = (value: string | undefined): Locale | null => (isLocale(value) ? value : null);

/** The language the person chose, or null before the first choice. */
export const readStoredLocale = () => toLocale(storage.getString(KEY));

export const storeLocale = (locale: Locale) => {
  storage.set(KEY, locale);
};

export const useStoredLocale = () => {
  const [value] = useMMKVString(KEY, storage);
  return toLocale(value);
};
