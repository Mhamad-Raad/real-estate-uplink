import type { NativeIntent } from 'expo-router';
import { keepHouseLink } from '@/features/onboarding';
import { reportError } from '@/lib/report-error';

/** Sees every link before the router does. Links open as they are; one too early is also kept. */
export const redirectSystemPath: NonNullable<NativeIntent['redirectSystemPath']> = ({ path }) => {
  try {
    keepHouseLink(path);
  } catch (error) {
    // Throwing here stops the app, and a full phone cannot store the link.
    reportError(error);
  }
  return path;
};
