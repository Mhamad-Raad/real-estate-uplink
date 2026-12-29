import { useCallback, useEffect } from 'react';
import { endFlight, landFlight } from './flight-store';

/** A page whose own photo is still loading takes over after this long. */
const LONGEST_WAIT = 600;

/** For the hero: call the result once its own photo shows. */
export const useLandPhoto = (code: string) => {
  const land = useCallback(() => {
    landFlight(code);
  }, [code]);
  useEffect(() => {
    const timer = setTimeout(land, LONGEST_WAIT);
    return () => {
      clearTimeout(timer);
    };
  }, [land]);
  return land;
};

/** For the house screen: no photo stays behind when it closes or has no house to show. */
export const useEndFlight = (code: string, hasFailed: boolean) => {
  useEffect(() => {
    if (hasFailed) endFlight(code);
  }, [code, hasFailed]);
  useEffect(
    () => () => {
      endFlight(code);
    },
    [code],
  );
};
