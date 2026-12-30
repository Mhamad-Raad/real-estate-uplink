import { useNavigation, type NativeStackNavigationProp } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';

type Screens = Record<string, object | undefined>;
export type ScreenNavigation = NativeStackNavigationProp<Screens>;

export const useScreenNavigation = () => useNavigation<ScreenNavigation>();

/**
 * Runs when the visitor starts to leave the screen, which may stay mounted: at the start of a swipe
 * back, or when another screen opens over it.
 */
export const useOnLeave = (onLeave: () => void) => {
  const navigation = useScreenNavigation();
  const leave = useEffectEvent(onLeave);
  useEffect(() => {
    const stops = [
      navigation.addListener('blur', () => {
        leave();
      }),
      navigation.addListener('transitionStart', ({ data }) => {
        if (data.closing) leave();
      }),
    ];
    return () => {
      stops.forEach((stop) => {
        stop();
      });
    };
  }, [navigation]);
};
