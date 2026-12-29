import { useListing } from '@uplink/api-client';
import type { Photo } from '@uplink/contracts';
import { radius, screenPadding, space } from '@uplink/design-tokens';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { photoSource } from '@/lib/photo-source';
import { EmptyState, Skeleton } from '@/ui';

const PHOTO_HEIGHT = 280;

const Gallery = ({ photos }: { readonly photos: readonly Photo[] }) => {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const photoWidth = width - 2 * screenPadding;
  return (
    <FlatList
      horizontal
      data={photos}
      keyExtractor={({ id }) => id}
      snapToInterval={photoWidth + space[3]}
      decelerationRate="fast"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.photos}
      testID="tour-gallery"
      renderItem={({ item }) => (
        <Image
          source={photoSource(item)}
          contentFit="cover"
          transition={160}
          accessible
          accessibilityLabel={t('tour.photo')}
          style={[styles.photo, { width: photoWidth }]}
        />
      )}
    />
  );
};

/**
 * This phone cannot draw the tour (no WebGL 2): say so, and show the house photos instead. The
 * close button stays in the bar above.
 */
export const TourFallback = ({ code }: { readonly code: string }) => {
  const { t } = useTranslation();
  const listing = useListing(code);
  return (
    <View style={styles.fallback} testID="tour-unsupported">
      <EmptyState title={t('tour.unsupported')} body={t('tour.unsupportedBody')} />
      {listing.data && <Gallery photos={listing.data.photos} />}
      {listing.isPending && (
        <View style={styles.loading}>
          <Skeleton height={PHOTO_HEIGHT} corner={radius.card} />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  fallback: { flex: 1, justifyContent: 'center', gap: space[2] },
  photos: { gap: space[3], paddingHorizontal: screenPadding },
  photo: { height: PHOTO_HEIGHT, borderRadius: radius.card },
  loading: { paddingHorizontal: screenPadding },
});
