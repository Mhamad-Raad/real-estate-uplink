import { radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { ListingCardSkeleton, Skeleton } from '@/ui';

/** Home's shape while its sections load. */
export const HomeSkeleton = () => {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityLabel={t('states.loading')}
      style={styles.skeleton}
      testID="home-loading"
    >
      <Skeleton width="30%" height={20} />
      <Skeleton height={360} corner={radius.card} />
      <Skeleton width="40%" height={20} />
      <ListingCardSkeleton />
      <ListingCardSkeleton />
    </View>
  );
};

const styles = StyleSheet.create({ skeleton: { gap: space[4], paddingTop: space[6] } });
