import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

/**
 * Whether the phone's Reduce Motion setting is on, kept up to date while the app runs. Reanimated's
 * own hook reads the setting only once at startup, so it serves only as the first value here.
 */
export const useReduceMotion = () => {
  const atStart = useReducedMotion();
  const [isOn, setIsOn] = useState(atStart);
  useEffect(() => {
    let isActive = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setIsOn(enabled);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => {
        if (isActive) setIsOn(enabled);
      },
      // The setting cannot be read on this phone: keep the value from startup.
      () => undefined,
    );
    return () => {
      isActive = false;
      subscription.remove();
    };
  }, []);
  return isOn;
};
