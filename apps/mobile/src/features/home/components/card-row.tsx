import type { ListingCard } from '@uplink/contracts';
import { screenPadding } from '@uplink/design-tokens';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useMemo, useRef, type ComponentRef, type ReactElement } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  useAnimatedRef,
  useDerivedValue,
  useScrollOffset,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import type { RowCell } from '@/features/photo-flight';
import { useReduceMotion } from '@/lib/reduce-motion';
import { PARALLAX_REACH } from '@/ui';
import { cardScreenX, distanceFromStart, longestScroll, photoShift, ROW_GAP } from '../row-motion';

type RenderCard = (card: ListingCard, index: number, cell: RowCell) => ReactElement;

type CardRowProps = {
  readonly cards: readonly ListingCard[];
  readonly width: number;
  readonly renderCard: RenderCard;
  /** The photos move a little slower than their cards. For large cards only. */
  readonly hasParallax?: boolean;
  readonly testID: string;
};

/** How far the row has moved from its first card, on the UI thread. */
const useRowDistance = (longest: number) => {
  const { isRTL } = I18nManager;
  const listRef = useAnimatedRef<FlashListRef<ListingCard>>();
  // No event comes before the first scroll, so the first offset is worked out here.
  const start = useSharedValue(isRTL ? longest : 0);
  const offset = useScrollOffset(listRef, start);
  const distance = useDerivedValue(() => distanceFromStart(offset.get(), longest, isRTL));
  return { distance, listRef };
};

type CellProps = Pick<CardRowProps, 'width' | 'renderCard'> & {
  readonly card: ListingCard;
  readonly index: number;
  readonly distance: SharedValue<number>;
  readonly shift?: SharedValue<number>;
};

const Cell = ({ card, index, width, distance, renderCard, shift }: CellProps) => {
  const { width: screenWidth } = useWindowDimensions();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const cell = useMemo<RowCell>(
    () => ({
      ref,
      screenX: () =>
        cardScreenX(
          { index, cardWidth: width, distance: distance.get() },
          screenWidth,
          I18nManager.isRTL,
        ),
      photoShift: shift,
    }),
    [distance, index, screenWidth, shift, width],
  );
  return (
    <View ref={ref} collapsable={false} style={{ width }}>
      {renderCard(card, index, cell)}
    </View>
  );
};

const ParallaxCell = (props: CellProps) => {
  const { index, width, distance } = props;
  const { isRTL } = I18nManager;
  const isStill = useReduceMotion();
  const shift = useDerivedValue(() =>
    isStill
      ? 0
      : photoShift({ index, cardWidth: width, distance: distance.get() }, PARALLAX_REACH, isRTL),
  );
  return <Cell {...props} shift={shift} />;
};

const Row = ({ cards, width, renderCard, hasParallax = false, testID }: CardRowProps) => {
  const { width: screenWidth } = useWindowDimensions();
  const longest = longestScroll({ count: cards.length, cardWidth: width, screenWidth });
  const { distance, listRef } = useRowDistance(longest);
  const RowCard = hasParallax ? ParallaxCell : Cell;
  return (
    <View style={styles.bleed}>
      <FlashList
        ref={listRef}
        horizontal
        data={cards}
        keyExtractor={(card) => card.id}
        renderItem={({ item, index }) => (
          <RowCard
            card={item}
            index={index}
            width={width}
            distance={distance}
            renderCard={renderCard}
          />
        )}
        ItemSeparatorComponent={Gap}
        showsHorizontalScrollIndicator={false}
        snapToInterval={width + ROW_GAP}
        decelerationRate="fast"
        contentContainerStyle={styles.content}
        testID={testID}
      />
    </View>
  );
};

/**
 * A sideways row that snaps card by card. Virtualized: a section can hold 30 houses. With another
 * number of houses it starts over, because a right-to-left offset depends on the row's length.
 */
export const CardRow = (props: CardRowProps) => <Row key={props.cards.length} {...props} />;

const Gap = () => <View style={styles.gap} />;

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -screenPadding },
  content: { paddingHorizontal: screenPadding },
  gap: { width: ROW_GAP },
});
