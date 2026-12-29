import { duration } from '@uplink/design-tokens';
import { FadeIn, FadeOut } from 'react-native-reanimated';
import { useReduceMotion } from '@/lib/reduce-motion';

/** A short fade in and out for overlays and room names; nothing with Reduce Motion. */
export const useFade = () => {
  const reduceMotion = useReduceMotion();
  return reduceMotion
    ? {}
    : { entering: FadeIn.duration(duration.base), exiting: FadeOut.duration(duration.fast) };
};
