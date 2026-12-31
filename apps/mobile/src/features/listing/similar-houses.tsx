import { useSimilarListings } from '@uplink/api-client';
import type { ListingCard as Card } from '@uplink/contracts';
import { screenPadding, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSaved } from '@/features/saved';
import { useLocale } from '@/lib/locale';
import { AppText, Button, ListingCard, ListingCardSkeleton, toListingCardData } from '@/ui';
import { Section } from './section';

const MAX_CARD = 340;

type SimilarHousesProps = {
  readonly code: string;
  readonly onOpen: (code: string) => void;
};

const SimilarRow = ({
  items,
  onOpen,
}: { readonly items: readonly Card[] } & Pick<SimilarHousesProps, 'onOpen'>) => {
  const locale = useLocale();
  const saved = useSaved();
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(MAX_CARD, Math.round(width * 0.84));
  return (
    <FlatList
      data={items}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyExtractor={({ code }) => code}
      snapToInterval={cardWidth + space[3]}
      decelerationRate="fast"
      // The row runs edge to edge; its first card lines up with the page text.
      style={styles.bleed}
      contentContainerStyle={styles.row}
      renderItem={({ item }) => (
        <View style={{ width: cardWidth }}>
          <ListingCard
            listing={toListingCardData(item, locale)}
            size="compact"
            isSaved={saved.isSaved(item.code)}
            onPress={() => {
              onOpen(item.code);
            }}
            onToggleSaved={() => {
              saved.toggle(item.code);
            }}
          />
        </View>
      )}
    />
  );
};

/** Houses like this one. Hidden when there are none; a small retry when they did not load. */
export const SimilarHouses = ({ code, onOpen }: SimilarHousesProps) => {
  const { t } = useTranslation();
  const similar = useSimilarListings(code);
  if (similar.data?.length === 0) return null;
  return (
    <Section title={t('listing.similarTitle')}>
      {similar.isPending && <ListingCardSkeleton />}
      {/* Houses already shown stay when reading them again fails. */}
      {similar.isError && similar.data === undefined && (
        <View style={styles.failed}>
          <AppText tone="text3">{t('listing.similarFailed')}</AppText>
          <Button
            variant="secondary"
            label={t('actions.retry')}
            onPress={() => {
              void similar.refetch();
            }}
          />
        </View>
      )}
      {similar.data && <SimilarRow items={similar.data} onOpen={onOpen} />}
    </Section>
  );
};

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -screenPadding },
  row: { gap: space[3], paddingHorizontal: screenPadding },
  failed: { gap: space[3], alignItems: 'flex-start' },
});
