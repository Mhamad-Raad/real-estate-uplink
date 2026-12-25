import type { Point } from '@uplink/contracts';
import {
  Accuracy,
  getCurrentPositionAsync,
  getLastKnownPositionAsync,
  requestForegroundPermissionsAsync,
} from 'expo-location';

export type PhonePosition =
  | { readonly kind: 'found'; readonly point: Point }
  | { readonly kind: 'denied' }
  | { readonly kind: 'unavailable' };

/** A position a few minutes old is still in the same city. */
const RECENT_MS = 10 * 60_000;
/** Indoors a first fix can take long; after this the person picks by hand. */
const PATIENCE_MS = 12_000;

/** The answer of `task`, or null when it takes longer than `ms`. */
const withinTime = async <T>(task: Promise<T>, ms: number): Promise<T | null> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      resolve(null);
    }, ms);
  });
  try {
    return await Promise.race([task, late]);
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Asks once for the approximate position (about 3 km is plenty to tell the city). Exact location is
 * never asked for: Android does not declare it, and iOS asks for reduced accuracy by default.
 * Rejects when the phone's location is switched off or fails.
 */
export const locatePhone = async (): Promise<PhonePosition> => {
  const { granted } = await requestForegroundPermissionsAsync();
  if (!granted) return { kind: 'denied' };
  const position = await withinTime(
    (async () =>
      (await getLastKnownPositionAsync({ maxAge: RECENT_MS })) ??
      getCurrentPositionAsync({ accuracy: Accuracy.Lowest, mayShowUserSettingsDialog: false }))(),
    PATIENCE_MS,
  );
  if (position === null) return { kind: 'unavailable' };
  return {
    kind: 'found',
    point: { lat: position.coords.latitude, lng: position.coords.longitude },
  };
};
