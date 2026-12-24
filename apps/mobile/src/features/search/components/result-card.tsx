import type { ListingCard as ListingCardContract } from '@uplink/contracts';
import { useRouter } from 'expo-router';
import { memo } from 'react';
import { useSaved } from '@/features/saved';
import { useLocale } from '@/lib/locale';
import { ListingCard, toListingCardData } from '@/ui';

type ResultCardProps = {
  readonly card: ListingCardContract;
  readonly size?: 'large' | 'compact';
  readonly isGlowing?: boolean;
};

/** A house card that opens its page and keeps its heart in step with the saved list. */
export const ResultCard = memo(function ResultCard({
  card,
  size = 'large',
  isGlowing = false,
}: ResultCardProps) {
  const router = useRouter();
  const locale = useLocale();
  const { isSaved, toggle } = useSaved();
  return (
    <ListingCard
      listing={toListingCardData(card, locale)}
      size={size}
      isSaved={isSaved(card.code)}
      isGlowing={isGlowing}
      onPress={() => {
        router.push({ pathname: '/house/[code]', params: { code: card.code } });
      }}
      onToggleSaved={() => {
        toggle(card.code);
      }}
    />
  );
});
