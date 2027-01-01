import { themes } from '@uplink/design-tokens';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useReduceMotion } from '@/lib/reduce-motion';
import {
  CENTRE,
  GLOW_END,
  GLOW_START,
  OPEN_START,
  POP,
  SQUARE_COUNT,
  STAGGER,
  TOTAL,
  offsetOf,
} from './splash-timeline';

// The splash is dark in both modes, like the native one before it.
const { color } = themes.dark;
const GRID = 96;
const GAP = GRID / 10;
const SQUARE = (GRID - GAP * 2) / 3;
const SPREAD = GRID * 0.9;
/** Row by row, as in the logo (`LogoGrid`). */
const TONES = [
  color.purple,
  color.purple,
  color.text,
  color.purple,
  color.purpleDark,
  color.purple,
  color.text,
  color.purple,
  color.purple,
];

type SquareProps = { readonly index: number; readonly time: SharedValue<number> };

const Square = ({ index, time }: SquareProps) => {
  const { across, down } = offsetOf(index);
  const start = index * STAGGER;
  const tone = TONES[index] ?? color.purple;
  const style = useAnimatedStyle(() => {
    const t = time.get();
    const pop = interpolate(t, [start, start + POP], [0, 1], 'clamp');
    const open = interpolate(t, [OPEN_START, TOTAL], [0, 1], 'clamp');
    return {
      backgroundColor:
        index === CENTRE ? interpolateColor(t, [GLOW_START, GLOW_END], [tone, color.accent]) : tone,
      transform: [
        { translateX: across * SPREAD * open },
        { translateY: down * SPREAD * open },
        { scale: pop * (1 + open * 0.6) },
      ],
    };
  });
  return <Animated.View style={[styles.square, style]} />;
};

/**
 * The first second of every launch: the logo grid builds up and opens into the first screen. It lies
 * over the app, so the screen under it is ready when it fades. Reduce Motion skips it. `onDone` runs once
 * it is over or skipped, for the status bar, which must be light until then.
 */
export const Splash = ({ onDone }: { readonly onDone: () => void }) => {
  const isStill = useReduceMotion();
  // Decided at launch: a setting read a moment later must not start the splash over a ready screen.
  const [isSkipped] = useState(isStill);
  const [isDone, setIsDone] = useState(false);
  const time = useSharedValue(0);
  useEffect(() => {
    if (isSkipped) return;
    time.set(
      withTiming(TOTAL, { duration: TOTAL, easing: Easing.linear }, () => {
        scheduleOnRN(setIsDone, true);
      }),
    );
  }, [isSkipped, time]);
  const fade = useAnimatedStyle(() => ({
    opacity: interpolate(time.get(), [OPEN_START, TOTAL], [1, 0], 'clamp'),
  }));
  const isOver = isSkipped || isStill || isDone;
  useEffect(() => {
    if (isOver) onDone();
  }, [isOver, onDone]);
  if (isOver) return null;
  return (
    <Animated.View
      testID="splash"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.backdrop, fade]}
    >
      <View style={styles.grid}>
        {Array.from({ length: SQUARE_COUNT }, (_, index) => (
          <Square key={index} index={index} time={time} />
        ))}
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  backdrop: { alignItems: 'center', justifyContent: 'center', backgroundColor: color.bg },
  grid: {
    width: GRID,
    height: GRID,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
    direction: 'ltr',
  },
  square: { width: SQUARE, height: SQUARE },
});
