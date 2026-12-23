import { duration, radius, space } from '@uplink/design-tokens';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { createStyles } from '@/lib/theme';

type PageDotsProps = { readonly count: number; readonly current: number };

/** The page dots; the current one is a short bar. Says "page 2 of 3" to screen readers. */
export const PageDots = ({ count, current }: PageDotsProps) => {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View
      testID="intro-dots"
      accessible
      accessibilityRole="text"
      accessibilityLabel={t('intro.page', {
        current: formatNumber(current + 1),
        total: formatNumber(count),
      })}
      style={styles.dots}
    >
      {Array.from({ length: count }, (_, index) => (
        <Animated.View
          key={index}
          layout={LinearTransition.duration(duration.fast)}
          style={[styles.dot, index === current && styles.current]}
        />
      ))}
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  dots: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  dot: {
    width: space[2],
    height: space[2],
    borderRadius: radius.pill,
    backgroundColor: color.lineStrong,
  },
  current: { width: space[6], backgroundColor: color.accent },
}));
