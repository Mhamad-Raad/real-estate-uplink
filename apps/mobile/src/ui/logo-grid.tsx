import { duration, type ColorToken } from '@uplink/design-tokens';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/lib/theme';
import { useReduceMotion } from '@/lib/reduce-motion';

/** Row by row, as in the logo. The squares never mirror. */
const SQUARES: readonly ColorToken[] = [
  ...(['purple', 'purple', 'text'] as const),
  ...(['purple', 'purpleDark', 'purple'] as const),
  ...(['text', 'purple', 'purple'] as const),
];
const STEP = 90;
const LOW = 0.25;

type SquareProps = { readonly index: number; readonly tone: ColorToken; readonly size: number };

const BlinkingSquare = ({ index, tone, size }: SquareProps) => {
  const { color } = useTheme();
  const isStill = useReduceMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (isStill) return;
    const blink = withSequence(
      withTiming(LOW, { duration: duration.base }),
      withTiming(1, { duration: duration.slow }),
      withDelay(STEP * SQUARES.length - duration.base, withTiming(1, { duration: 0 })),
    );
    opacity.set(withDelay(index * STEP, withRepeat(blink, -1)));
  }, [index, isStill, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View style={[{ width: size, height: size, backgroundColor: color[tone] }, style]} />
  );
};

type LogoGridProps = { readonly size?: number; readonly isBlinking?: boolean };

/** The 3×3 logo mark. */
export const LogoGrid = ({ size = 40, isBlinking = false }: LogoGridProps) => {
  const { color } = useTheme();
  const gap = size / 10;
  const square = (size - gap * 2) / 3;
  return (
    <View style={[styles.grid, { width: size, height: size, gap }]} accessible={false}>
      {SQUARES.map((tone, index) =>
        isBlinking ? (
          <BlinkingSquare key={index} index={index} tone={tone} size={square} />
        ) : (
          <View
            key={index}
            style={{ width: square, height: square, backgroundColor: color[tone] }}
          />
        ),
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', direction: 'ltr' },
});
