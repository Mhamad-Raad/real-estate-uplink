import { screenPadding, space } from '@uplink/design-tokens';
import { useState } from 'react';
import { StyleSheet, View, type FlatList, type ListRenderItem } from 'react-native';
import Animated, { type AnimatedRef, type ScrollHandlerProcessed } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@/lib/locale';
import { AppText, ListingCard, type ListingCardData } from '@/ui';
import { sampleListings } from '../samples';

/** More than one run covers (20 s at 2,000 pt/s is about 90 cards), so every frame brings new rows. */
const ROW_COUNT = 200;

export type PhotoRow = {
  readonly key: string;
  readonly index: number;
  readonly listing: ListingCardData;
};

const buildRows = (listings: readonly ListingCardData[]): PhotoRow[] =>
  Array.from({ length: ROW_COUNT }, (_, index) => index).flatMap((index) => {
    const listing = listings[index % listings.length];
    return listing ? [{ key: String(index), index, listing }] : [];
  });

const Gap = () => <View style={styles.gap} />;

type PhotoListProps = {
  readonly listRef: AnimatedRef<FlatList<PhotoRow>>;
  readonly title: string;
  readonly onScroll: ScrollHandlerProcessed;
  /** Room at the end for the floating panel. */
  readonly bottomSpace: number;
  readonly onContentHeight: (height: number) => void;
  readonly onViewportHeight: (height: number) => void;
};

/** The vertical list of large cards, as Home's "Latest" will be. Virtualized like any long list. */
export const PhotoList = ({
  listRef,
  title,
  onScroll,
  bottomSpace,
  onContentHeight,
  onViewportHeight,
}: PhotoListProps) => {
  const insets = useSafeAreaInsets();
  const rows = buildRows(sampleListings(useLocale()));
  const [saved, setSaved] = useState<ReadonlySet<number>>(new Set());
  const renderItem: ListRenderItem<PhotoRow> = ({ item }) => (
    <ListingCard
      listing={item.listing}
      isSaved={saved.has(item.index)}
      onPress={() => undefined}
      onToggleSaved={() => {
        const next = new Set(saved);
        if (!next.delete(item.index)) next.add(item.index);
        setSaved(next);
      }}
    />
  );
  return (
    <Animated.FlatList
      ref={listRef}
      data={rows}
      extraData={saved}
      renderItem={renderItem}
      ItemSeparatorComponent={Gap}
      ListHeaderComponent={
        <AppText variant="display" language="en" accessibilityRole="header" style={styles.title}>
          {title}
        </AppText>
      }
      onScroll={onScroll}
      onLayout={({ nativeEvent }) => {
        onViewportHeight(nativeEvent.layout.height);
      }}
      onContentSizeChange={(_, height) => {
        onContentHeight(height);
      }}
      contentContainerStyle={{
        paddingHorizontal: screenPadding,
        paddingTop: insets.top + space[18],
        paddingBottom: bottomSpace + space[4],
      }}
    />
  );
};

const styles = StyleSheet.create({
  gap: { height: space[6] },
  title: { marginBottom: space[6] },
});
