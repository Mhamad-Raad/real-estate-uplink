import { Appearance } from 'react-native';
import { useMMKVString } from 'react-native-mmkv';
import { storage } from '../storage';

const KEY = 'appearance';

export const APPEARANCES = ['system', 'light', 'dark'] as const;
export type AppearanceChoice = (typeof APPEARANCES)[number];

const toChoice = (value: string | undefined): AppearanceChoice =>
  APPEARANCES.find((choice) => choice === value) ?? 'system';

/** Tells the phone too, so the keyboard, sheets and system glass match the app. */
const apply = (choice: AppearanceChoice) => {
  Appearance.setColorScheme(choice === 'system' ? 'auto' : choice);
};

export const applyStoredAppearance = () => {
  apply(toChoice(storage.getString(KEY)));
};

export const changeAppearance = (choice: AppearanceChoice) => {
  storage.set(KEY, choice);
  apply(choice);
};

export const useAppearance = () => {
  const [value] = useMMKVString(KEY, storage);
  return toChoice(value);
};
