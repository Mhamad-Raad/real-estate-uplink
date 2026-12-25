import type { ListingCard } from '@uplink/contracts';
import { screenPadding, space } from '@uplink/design-tokens';
import { FlashList } from '@shopify/flash-list';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

type CardRowProps = {
  readonly cards: readonly ListingCard[];
  readonly width: number;
  readonly renderCard: (card: ListingCard, index: number) => ReactElement;
  readonly testID: string;
};

/** A horizontal row that snaps card by card. Virtualized: a section can hold 30 houses. */
export const CardRow = ({ cards, width, renderCard, testID }: CardRowProps) => (
  <View style={styles.bleed}>
    <FlashList
      horizontal
      data={cards}
      keyExtractor={(card) => card.id}
      renderItem={({ item, index }) => <View style={{ width }}>{renderCard(item, index)}</View>}
      ItemSeparatorComponent={Gap}
      showsHorizontalScrollIndicator={false}
      snapToInterval={width + space[3]}
      decelerationRate="fast"
      contentContainerStyle={styles.content}
      testID={testID}
    />
  </View>
);

const Gap = () => <View style={styles.gap} />;

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -screenPadding },
  content: { paddingHorizontal: screenPadding },
  gap: { width: space[3] },
});
