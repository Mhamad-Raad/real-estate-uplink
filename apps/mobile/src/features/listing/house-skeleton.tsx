import { radius, screenPadding, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions } from 'react-native';
import { heroHeight } from '@/features/photo-flight';
import { createStyles } from '@/lib/theme';
import { Skeleton } from '@/ui';

/** The house page's shape while it loads: hero, title, price card and facts. */
export const HouseSkeleton = () => {
  const styles = useStyles();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  return (
    <View
      accessible
      accessibilityLabel={t('states.loading')}
      accessibilityState={{ busy: true }}
      style={styles.page}
      testID="house-loading"
    >
      <Skeleton height={heroHeight(width)} corner={0} />
      <View style={styles.body}>
        <Skeleton width="75%" height={28} />
        <Skeleton width="45%" height={16} />
        <Skeleton height={140} corner={radius.card} />
        <View style={styles.grid}>
          {[0, 1, 2, 3].map((cell) => (
            <View key={cell} style={styles.cell}>
              <Skeleton height={56} corner={radius.input} />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  page: { flex: 1, backgroundColor: color.bg },
  body: { gap: space[4], padding: screenPadding },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  cell: { flexGrow: 1, flexBasis: '45%' },
}));
