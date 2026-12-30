import { duration, themes } from '@uplink/design-tokens';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { haptics } from '@/lib/haptics';
import { useReduceMotion } from '@/lib/reduce-motion';
import { useOnLeave, useScreenNavigation } from '@/lib/use-on-leave';
import { coverRadius, doorAt } from './hero-motion';

// The tour is dark in both modes, and so is the door into it.
const { color } = themes.dark;

/** A tour that has not opened by then never will, and the house page gets its door back. */
const LONGEST_WAIT = 1000;

/**
 * Walking into the tour: `open` opens the door at that height on the screen, then goes to the
 * tour. With Reduce Motion it goes at once, and the tour only fades in.
 */
export const useTourDoor = (onTour: () => void) => {
  const isStill = useReduceMotion();
  const navigation = useScreenNavigation();
  const [doorY, setDoorY] = useState<number | null>(null);
  // Known at once, also to a second tap that comes before the next render.
  const step = useRef<'outside' | 'opening' | 'inside'>('outside');
  const giveUp = useRef<ReturnType<typeof setTimeout>>(undefined);
  const close = useCallback(() => {
    clearTimeout(giveUp.current);
    step.current = 'outside';
    setDoorY(null);
  }, []);
  useFocusEffect(close);
  // Once inside, the door stays open below the tour while that fades in, until the visitor is back.
  useOnLeave(() => {
    if (step.current === 'opening') close();
    // A swipe back can still be cancelled, so only a page that is covered stops waiting.
    if (!navigation.isFocused()) clearTimeout(giveUp.current);
  });
  useEffect(
    () => () => {
      clearTimeout(giveUp.current);
    },
    [],
  );
  const enter = () => {
    if (step.current !== 'opening') return;
    if (!navigation.isFocused()) {
      close();
      return;
    }
    step.current = 'inside';
    giveUp.current = setTimeout(() => {
      if (step.current === 'inside' && navigation.isFocused()) close();
    }, LONGEST_WAIT);
    onTour();
  };
  const open = (y: number) => {
    if (step.current !== 'outside') return;
    haptics.light();
    step.current = 'opening';
    if (isStill) enter();
    else setDoorY(y);
  };
  return { doorY, open, enter };
};

type TourDoorProps = { readonly y: number; readonly onOpened: () => void };

/** A circle of violet light and then the dark room, growing from the button over the whole page. */
export const TourDoor = ({ y, onOpened }: TourDoorProps) => {
  const { width, height } = useWindowDimensions();
  const radius = coverRadius(y, { width, height });
  const progress = useSharedValue(0);
  const enter = useEffectEvent(onOpened);
  useEffect(() => {
    const finish = () => {
      enter();
    };
    // Closing the door also stops this: a shared value cancels its animation when it unmounts.
    progress.set(
      withTiming(1, { duration: duration.slow, easing: Easing.linear }, (hasFinished) => {
        if (hasFinished) scheduleOnRN(finish);
      }),
    );
  }, [progress]);
  const light = useAnimatedStyle(() => ({ transform: [{ scale: doorAt(progress.get()).light }] }));
  const room = useAnimatedStyle(() => ({ transform: [{ scale: doorAt(progress.get()).room }] }));
  const circle = {
    width: radius * 2,
    height: radius * 2,
    borderRadius: radius,
    top: y - radius,
    start: width / 2 - radius,
  };
  return (
    // Takes every touch: the way in is already chosen.
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.door}
      testID="tour-door"
    >
      <Animated.View style={[styles.circle, styles.light, circle, light]} />
      <Animated.View style={[styles.circle, styles.room, circle, room]} />
    </View>
  );
};

const styles = StyleSheet.create({
  door: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  circle: { position: 'absolute' },
  light: { backgroundColor: color.purple },
  room: { backgroundColor: color.bg },
});
