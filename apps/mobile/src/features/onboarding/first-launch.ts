import type { Locale } from '@uplink/i18n';
import { useMMKVBoolean, useMMKVString } from 'react-native-mmkv';
import { readStoredLocale, useStoredLocale } from '@/lib/locale';
import { storage } from '@/lib/storage';

const INTRO_SEEN = 'introSeen';
const CITY = 'cityId';

/** Where the first launch stands: language, then the intro once, then the city once, then the app. */
export type FirstLaunchStep = 'language' | 'intro' | 'city' | 'app';

type Progress = {
  readonly locale: Locale | null;
  readonly hasSeenIntro: boolean;
  readonly cityId: string | null;
};

export const firstLaunchStep = ({ locale, hasSeenIntro, cityId }: Progress): FirstLaunchStep => {
  if (locale === null) return 'language';
  if (!hasSeenIntro) return 'intro';
  if (cityId === null) return 'city';
  return 'app';
};

export const markIntroSeen = () => {
  storage.set(INTRO_SEEN, true);
};

/** The person's own choice, by location or by hand. It wins until they change it. */
export const storeCityId = (cityId: string) => {
  storage.set(CITY, cityId);
};

const toCityId = (value: string | undefined) =>
  value === undefined || value === '' ? null : value;

/** The city the person chose, or null before the first choice. Only its id ever leaves the phone. */
export const useCityId = () => {
  const [value] = useMMKVString(CITY, storage);
  return toCityId(value);
};

/** The same answer outside a component, as for a link that opens the app. */
export const isFirstLaunchDone = () =>
  firstLaunchStep({
    locale: readStoredLocale(),
    hasSeenIntro: storage.getBoolean(INTRO_SEEN) ?? false,
    cityId: toCityId(storage.getString(CITY)),
  }) === 'app';

export const useFirstLaunchStep = () => {
  const locale = useStoredLocale();
  const [hasSeenIntro = false] = useMMKVBoolean(INTRO_SEEN, storage);
  const cityId = useCityId();
  return firstLaunchStep({ locale, hasSeenIntro, cityId });
};
