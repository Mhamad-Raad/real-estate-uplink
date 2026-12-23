import type { City } from '@uplink/contracts';
import { useEffect, useRef, useState } from 'react';
import { locatePhone } from './locate-phone';
import { nearestCity } from './nearest-city';

/** What came of "Use my location". Every outcome but a city asks the person to pick by hand. */
export type LocateState = 'idle' | 'locating' | 'denied' | 'notServed' | 'unavailable';

/**
 * Finds the nearest city we serve from the phone's approximate position, then hands it to
 * `onFound`. The position itself is never stored or sent.
 */
export const useLocateCity = (cities: readonly City[], onFound: (city: City) => void) => {
  const [state, setState] = useState<LocateState>('idle');
  // A fix can take seconds. If the person leaves meanwhile, it must not change the city or navigate.
  const isShown = useRef(true);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);
  const locate = async () => {
    setState('locating');
    const position = await locatePhone().then(
      (result) => result,
      () => ({ kind: 'unavailable' as const }),
    );
    if (!isShown.current) return;
    if (position.kind !== 'found') {
      setState(position.kind);
      return;
    }
    const city = nearestCity(position.point, cities);
    if (city === undefined) {
      setState('notServed');
      return;
    }
    setState('idle');
    onFound(city);
  };
  return { state, locate };
};
