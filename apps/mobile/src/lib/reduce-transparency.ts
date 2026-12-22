import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the iOS Reduce Transparency setting is on, kept up to date while the app runs. Android has no
 * such setting, so it stays off there.
 */
export const useReduceTransparency = () => {
  const [isOn, setIsOn] = useState(false);
  useEffect(() => {
    let isActive = true;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      (enabled) => {
        setIsOn(enabled);
      },
    );
    AccessibilityInfo.isReduceTransparencyEnabled().then(
      (enabled) => {
        if (isActive) setIsOn(enabled);
      },
      // The setting cannot be read on this phone: keep the glass on.
      () => undefined,
    );
    return () => {
      isActive = false;
      subscription.remove();
    };
  }, []);
  return isOn;
};
