import { duration, radius, space } from '@uplink/design-tokens';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';
import { Glass } from './glass';
import { LogoGrid } from './logo-grid';
import { useReduceMotion } from '@/lib/reduce-motion';

const PULSE_EVERY = 4000;

type Badge360Props = {
  /** Only one thing glows on a screen at a time. */
  readonly isGlowing?: boolean;
};

export const Badge360 = ({ isGlowing = false }: Badge360Props) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const isStill = useReduceMotion();
  const glow = useSharedValue(0);
  useEffect(() => {
    if (!isGlowing || isStill) {
      glow.set(0);
      return;
    }
    const pulse = withSequence(
      withTiming(1, { duration: duration.hero }),
      withTiming(0, { duration: duration.hero }),
    );
    glow.set(withRepeat(withDelay(PULSE_EVERY - duration.hero * 2, pulse), -1));
  }, [glow, isGlowing, isStill]);
  const halo = useAnimatedStyle(() => ({ opacity: glow.get() }));
  return (
    <View accessible accessibilityLabel={t('card.hasTour')} style={styles.badge}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.halo, halo]} />
      <Glass level="pill" radius={radius.pill} hasText style={styles.pill}>
        <LogoGrid size={14} />
        <AppText variant="caption">{t('card.tourBadge')}</AppText>
      </Glass>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  badge: { alignSelf: 'flex-start' },
  halo: {
    borderRadius: radius.pill,
    boxShadow: `0 0 ${space[5]}px ${space[1]}px ${color.purple}`,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: 36,
    paddingHorizontal: space[3],
  },
}));
