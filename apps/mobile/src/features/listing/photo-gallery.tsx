import type { Photo, PublicListingStatus } from '@uplink/contracts';
import { radius, screenPadding, space } from '@uplink/design-tokens';
import { formatNumber } from '@uplink/i18n';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type ListViewToken,
} from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { heroHeight, useLandPhoto } from '@/features/photo-flight';
import { photoSource } from '@/lib/photo-source';
import { useReduceMotion } from '@/lib/reduce-motion';
import { AppText, Glass, StatusBadge } from '@/ui';
import { stretchAt } from './hero-motion';
import { PhotoCounter } from './photo-counter';
import { PhotoViewer } from './photo-viewer';
import { useStartPosition, useVisibleIndex, VIEWABILITY } from './use-visible-index';
import { WalkInsideButton } from './walk-inside-button';

const SampleBadge = () => {
  const { t } = useTranslation();
  return (
    <Glass level="pill" radius={radius.pill} hasText style={styles.pill}>
      <AppText variant="caption">{t('listing.sample')}</AppText>
    </Glass>
  );
};

/** Pulling the page down past the top stretches the photo, unless Reduce Motion is on. */
const useStretch = (scrollY: SharedValue<number>, height: number) => {
  const isStill = useReduceMotion();
  return useAnimatedStyle(() => {
    const { translateY, scale } = stretchAt(scrollY.get(), height, isStill);
    return { transform: [{ translateY }, { scale }] };
  });
};

type HeroPhotosProps = {
  readonly photos: readonly Photo[];
  readonly width: number;
  readonly height: number;
  readonly onIndex: (info: { readonly viewableItems: readonly ListViewToken[] }) => void;
  readonly onOpen: (index: number) => void;
  /** The first photo is on screen, or cannot be. */
  readonly onFirstPhoto: () => void;
};

const HeroPhotos = ({ photos, width, height, onIndex, onOpen, onFirstPhoto }: HeroPhotosProps) => {
  const { t } = useTranslation();
  const position = useStartPosition();
  return (
    <FlatList
      {...position}
      testID="photo-gallery-list"
      data={photos}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      getItemLayout={(_, item) => ({ length: width, offset: width * item, index: item })}
      keyExtractor={({ id }) => id}
      onViewableItemsChanged={onIndex}
      viewabilityConfig={VIEWABILITY}
      windowSize={3}
      initialNumToRender={1}
      renderItem={({ item, index }) => (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={t('listing.photoLabel', {
            current: formatNumber(index + 1),
            total: formatNumber(photos.length),
          })}
          accessibilityHint={t('listing.openPhotos')}
          onPress={() => {
            onOpen(index);
          }}
        >
          <Image
            source={photoSource(item)}
            {...(item.placeholder !== null && { placeholder: { thumbhash: item.placeholder } })}
            contentFit="cover"
            transition={160}
            {...(index === 0 && { onDisplay: onFirstPhoto, onError: onFirstPhoto })}
            style={{ width, height }}
          />
        </Pressable>
      )}
    />
  );
};

type PhotoGalleryProps = {
  readonly code: string;
  readonly photos: readonly Photo[];
  readonly status: PublicListingStatus;
  readonly isSample: boolean;
  readonly scrollY: SharedValue<number>;
  /** Missing when the house has no tour. */
  readonly onWalkInside: ((y: number) => void) | undefined;
};

/** The hero: swipe through the photos, tap one to see them all full screen. */
export const PhotoGallery = ({
  code,
  photos,
  status,
  isSample,
  scrollY,
  onWalkInside,
}: PhotoGalleryProps) => {
  const { width } = useWindowDimensions();
  const height = heroHeight(width);
  const { index, onViewableItemsChanged } = useVisibleIndex();
  const [openAt, setOpenAt] = useState<number | null>(null);
  const landPhoto = useLandPhoto(code);
  const stretch = useStretch(scrollY, height);
  return (
    <View style={{ height }} testID="photo-gallery">
      <Animated.View style={[StyleSheet.absoluteFill, stretch]}>
        <HeroPhotos
          photos={photos}
          width={width}
          height={height}
          onIndex={onViewableItemsChanged}
          onOpen={setOpenAt}
          onFirstPhoto={landPhoto}
        />
      </Animated.View>
      <View pointerEvents="box-none" style={styles.overlay}>
        {onWalkInside && <WalkInsideButton onPress={onWalkInside} />}
        <View pointerEvents="box-none" style={styles.row}>
          <View style={styles.badges}>
            {isSample && <SampleBadge />}
            <StatusBadge status={status} />
          </View>
          <PhotoCounter index={index} total={photos.length} />
        </View>
      </View>
      <PhotoViewer
        isOpen={openAt !== null}
        photos={photos}
        startIndex={openAt ?? 0}
        onClose={() => {
          setOpenAt(null);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    gap: space[4],
    paddingHorizontal: screenPadding,
    paddingBottom: space[4],
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  // All the free width: one measured to fit can round down and push the last badge to a second row.
  badges: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  pill: { justifyContent: 'center', minHeight: 32, paddingHorizontal: space[3] },
});
