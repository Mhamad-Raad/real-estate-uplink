import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

// One value for the whole app: a list can hold many cards that ask, and each would listen and read.
let isOn: boolean | undefined;
const watchers = new Set<() => void>();
let stopListening: (() => void) | undefined;

const setIsOn = (enabled: boolean) => {
  isOn = enabled;
  watchers.forEach((notify) => {
    notify();
  });
};

const listen = () => {
  let isReadingStale = false;
  const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
    isReadingStale = true;
    setIsOn(enabled);
  });
  AccessibilityInfo.isReduceMotionEnabled().then(
    (enabled) => {
      if (!isReadingStale) setIsOn(enabled);
    },
    // The setting cannot be read on this phone: keep the value from startup.
    () => undefined,
  );
  return () => {
    isReadingStale = true;
    subscription.remove();
  };
};

const watch = (notify: () => void) => {
  watchers.add(notify);
  stopListening ??= listen();
  return () => {
    watchers.delete(notify);
    if (watchers.size > 0) return;
    stopListening?.();
    stopListening = undefined;
  };
};

/**
 * Whether the phone's Reduce Motion setting is on, kept up to date while the app runs. Reanimated's
 * own hook reads the setting only once at startup, so it serves only as the first value here.
 */
export const useReduceMotion = () => {
  const atStart = useReducedMotion();
  return useSyncExternalStore(watch, () => isOn ?? atStart);
};
