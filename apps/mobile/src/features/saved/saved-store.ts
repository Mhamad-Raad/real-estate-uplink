import { instantSchema, listingCodeSchema } from '@uplink/contracts';
import { useCallback, useMemo } from 'react';
import { useMMKVString } from 'react-native-mmkv';
import { storage } from '@/lib/storage';

const KEY = 'saved-houses';
/** Far more than anyone keeps; stops the list from growing without end. */
export const MAX_SAVED = 200;

export type SavedHouse = { readonly code: string; readonly savedAt: string };

const toSavedHouse = (entry: unknown): SavedHouse | null => {
  if (typeof entry !== 'object' || entry === null) return null;
  const code = listingCodeSchema.safeParse('code' in entry ? entry.code : undefined);
  const savedAt = instantSchema.safeParse('savedAt' in entry ? entry.savedAt : undefined);
  return code.success && savedAt.success ? { code: code.data, savedAt: savedAt.data } : null;
};

/**
 * The saved list as stored, newest first. Entries that do not read as a saved house (an older
 * format, a broken write) are left out, so one bad entry never empties the whole list.
 */
export const parseSaved = (stored: string | undefined): SavedHouse[] => {
  if (stored === undefined) return [];
  const parsed = safeJson(stored);
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  return parsed.flatMap((entry: unknown) => {
    const house = toSavedHouse(entry);
    if (house === null || seen.has(house.code)) return [];
    seen.add(house.code);
    return [house];
  });
};

const safeJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
};

/** Adds the house at the top, or takes it out when it is already there. */
export const toggleIn = (list: readonly SavedHouse[], code: string, now: Date): SavedHouse[] =>
  list.some((house) => house.code === code)
    ? list.filter((house) => house.code !== code)
    : [{ code, savedAt: now.toISOString() }, ...list].slice(0, MAX_SAVED);

export const removeFrom = (list: readonly SavedHouse[], code: string): SavedHouse[] =>
  list.filter((house) => house.code !== code);

const write = (list: readonly SavedHouse[]) => {
  storage.set(KEY, JSON.stringify(list));
};

/** Saved houses live on the phone only: there are no accounts in v1 (PLAN §3). */
export const useSaved = () => {
  const [stored] = useMMKVString(KEY, storage);
  const houses = useMemo(() => parseSaved(stored), [stored]);
  const codes = useMemo(() => new Set(houses.map(({ code }) => code)), [houses]);
  // Each change reads the latest list, so two quick taps never undo each other.
  const toggle = useCallback((code: string) => {
    write(toggleIn(parseSaved(storage.getString(KEY)), code, new Date()));
  }, []);
  const remove = useCallback((code: string) => {
    write(removeFrom(parseSaved(storage.getString(KEY)), code));
  }, []);
  const isSaved = useCallback((code: string) => codes.has(code), [codes]);
  return { houses, isSaved, toggle, remove };
};
