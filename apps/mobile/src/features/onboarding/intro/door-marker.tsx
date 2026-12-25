import { duration, radius, space, themes } from '@uplink/design-tokens';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from '@/lib/reduce-motion';
import { createStyles } from '@/lib/theme';
import { AppText, Glass } from '@/ui';

const RING = 56;
// Over a photo the ring is light in both modes, like the tour's own doors.
const ON_PHOTO = themes.dark.color.text;
const PULSE = duration.hero * 2;

/** A door in a tour: a ring that pulses (still under Reduce Motion) over the next room's name. */
export const DoorMarker = ({ room }: { readonly room: string }) => {
  const styles = useStyles();
  const isStill = useReduceMotion();
  const wave = useSharedValue(0);
  useEffect(() => {
    if (isStill) {
      wave.set(0);
      return;
    }
    wave.set(withRepeat(withTiming(1, { duration: PULSE, easing: Easing.out(Easing.quad) }), -1));
  }, [isStill, wave]);
  const ripple = useAnimatedStyle(() => ({
    opacity: 0.6 * (1 - wave.get()),
    transform: [{ scale: 1 + wave.get() * 0.7 }],
  }));
  return (
    <View testID="intro-door" style={styles.marker}>
      <View style={styles.ringBox}>
        {!isStill && <Animated.View style={[StyleSheet.absoluteFill, styles.ripple, ripple]} />}
        <View style={styles.ring} />
      </View>
      <Glass level="pill" radius={radius.pill} hasText style={styles.label}>
        <AppText variant="caption">{room}</AppText>
      </Glass>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  marker: { alignItems: 'center', gap: space[2] },
  ringBox: { width: RING, height: RING },
  ring: {
    flex: 1,
    borderRadius: radius.pill,
    borderWidth: 3,
    borderColor: ON_PHOTO,
    backgroundColor: color.purple,
    opacity: 0.85,
  },
  ripple: { borderRadius: radius.pill, borderWidth: 3, borderColor: color.accent },
  label: { paddingHorizontal: space[3], paddingVertical: space[1] },
}));
