import { duration, radius, space } from '@uplink/design-tokens';
import { useEffect } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { createStyles } from '@/lib/theme';
import { useReduceMotion } from '@/lib/reduce-motion';

type SkeletonProps = {
  readonly width?: DimensionValue;
  readonly height: number;
  readonly corner?: number;
};

/** Stands in for content while it loads. */
export const Skeleton = ({ width = '100%', height, corner = radius.chip }: SkeletonProps) => {
  const styles = useStyles();
  const isStill = useReduceMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!isStill) opacity.set(withRepeat(withTiming(0.5, { duration: duration.hero }), -1, true));
  }, [isStill, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[styles.block, { width, height, borderRadius: corner }, style]} />;
};

export const ListingCardSkeleton = () => {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Skeleton width={112} height={112} corner={radius.input} />
      <View style={styles.lines}>
        <Skeleton width="80%" height={20} />
        <Skeleton width="50%" height={14} />
        <Skeleton width="60%" height={24} />
      </View>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  block: { backgroundColor: color.surface2 },
  card: {
    flexDirection: 'row',
    gap: space[4],
    padding: space[3],
    borderRadius: radius.card,
    backgroundColor: color.surface,
  },
  lines: { flex: 1, justifyContent: 'center', gap: space[3] },
}));
