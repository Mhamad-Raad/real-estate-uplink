import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Follows the iOS "Reduce Transparency" setting. Android has no such setting. */
export const useReduceTransparency = () => {
  const [isReduced, setIsReduced] = useState(false);
  useEffect(() => {
    let isActive = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then((value) => {
      if (isActive) setIsReduced(value);
    });
    const listener = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setIsReduced);
    return () => {
      isActive = false;
      listener.remove();
    };
  }, []);
  return isReduced;
};
