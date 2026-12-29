import { duration, themes } from '@uplink/design-tokens';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useReduceMotion } from '@/lib/reduce-motion';
import { coverRadius, doorAt } from './hero-motion';

// The tour is dark in both modes, and so is the door into it.
const { color } = themes.dark;

/**
 * Walking into the tour: `open` opens the door at that height on the screen, then goes to the
 * tour. With Reduce Motion it goes at once, and the tour only fades in.
 */
export const useTourDoor = (onTour: () => void) => {
  const isStill = useReduceMotion();
  const [doorY, setDoorY] = useState<number | null>(null);
  // Stays open below the tour while that fades in, and is gone when the visitor comes back.
  useFocusEffect(
    useCallback(() => {
      setDoorY(null);
    }, []),
  );
  const open = (y: number) => {
    if (isStill) onTour();
    else setDoorY(y);
  };
  return { doorY, open };
};

type TourDoorProps = { readonly y: number; readonly onOpened: () => void };

/** A circle of violet light and then the dark room, growing from the button over the whole page. */
export const TourDoor = ({ y, onOpened }: TourDoorProps) => {
  const { width, height } = useWindowDimensions();
  const radius = coverRadius(y, { width, height });
  const progress = useSharedValue(0);
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    progress.set(
      withTiming(1, { duration: duration.slow, easing: Easing.linear }, (hasFinished) => {
        if (hasFinished) scheduleOnRN(setIsOpen, true);
      }),
    );
    return () => {
      cancelAnimation(progress);
    };
  }, [progress]);
  const enter = useEffectEvent(onOpened);
  useEffect(() => {
    if (isOpen) enter();
  }, [isOpen]);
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
