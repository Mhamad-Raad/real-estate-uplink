import { listingCodeSchema } from '@uplink/contracts';
import { storage } from '@/lib/storage';
import { isFirstLaunchDone } from './first-launch';

/** In storage and not in memory, as choosing a language can restart the app. */
const KEY = 'houseLink';

const HOUSE = /\/house\/([^/]+)(\/tour)?\/?$/;

/** The page of a house link, from a full URL or a path. Null for every other link. */
const housePathOf = (url: string) => {
  // What follows ? or # can hold the address of another page, which is not the one opened.
  const [page = ''] = url.split(/[?#]/, 1);
  const [, code, tour] = HOUSE.exec(page) ?? [];
  const parsed = listingCodeSchema.safeParse(code);
  if (!parsed.success) return null;
  return tour === undefined
    ? (`/house/${parsed.data}` as const)
    : (`/house/${parsed.data}/tour` as const);
};

/**
 * A house link opened before the first launch is finished waits until it is: the language, intro
 * and city steps come first and would lose it. The newest link wins.
 */
export const keepHouseLink = (url: string) => {
  if (isFirstLaunchDone()) return;
  const path = housePathOf(url);
  if (path !== null) storage.set(KEY, path);
};

/** The house that waited for the first launch, given once. */
export const takeHouseLink = () => {
  const kept = storage.getString(KEY);
  if (kept === undefined) return null;
  storage.remove(KEY);
  return housePathOf(kept);
};
