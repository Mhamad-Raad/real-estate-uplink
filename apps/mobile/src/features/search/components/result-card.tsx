import type { ListingCard as ListingCardContract } from '@uplink/contracts';
import { memo, useRef, type ComponentRef } from 'react';
import type { View } from 'react-native';
import { useOpenHouse, type RowCell } from '@/features/photo-flight';
import { useSaved } from '@/features/saved';
import { useLocale } from '@/lib/locale';
import { ListingCard, PHOTO_CORNER, toListingCardData } from '@/ui';

type ResultCardProps = {
  readonly card: ListingCardContract;
  readonly size?: 'large' | 'compact';
  readonly isGlowing?: boolean;
  /** Set in a sideways row. */
  readonly cell?: RowCell;
};

/** A house card that opens its page and keeps its heart in step with the saved list. */
export const ResultCard = memo(function ResultCard({
  card,
  size = 'large',
  isGlowing = false,
  cell,
}: ResultCardProps) {
  const openHouse = useOpenHouse();
  const photoRef = useRef<ComponentRef<typeof View>>(null);
  const locale = useLocale();
  const { isSaved, toggle } = useSaved();
  return (
    <ListingCard
      listing={toListingCardData(card, locale)}
      size={size}
      isSaved={isSaved(card.code)}
      isGlowing={isGlowing}
      photoRef={photoRef}
      photoShift={cell?.photoShift}
      onPress={() => {
        openHouse(card.code, {
          photo: card.coverPhoto,
          corner: PHOTO_CORNER[size],
          frame: photoRef,
          cell,
        });
      }}
      onToggleSaved={() => {
        toggle(card.code);
      }}
    />
  );
});
