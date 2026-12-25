import type { ListingCard as ListingCardContract } from '@uplink/contracts';
import { useRouter } from 'expo-router';
import { memo } from 'react';
import { useLocale } from '@/lib/locale';
import { ListingCard } from '@/ui';
import { toCardData } from '../card-data';
import { useSavedHouses } from '../saved-houses';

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
  const isSaved = useSavedHouses((state) => state.ids.has(card.id));
  const toggle = useSavedHouses((state) => state.toggle);
  return (
    <ListingCard
      listing={toCardData(card, locale)}
      size={size}
      isSaved={isSaved}
      isGlowing={isGlowing}
      onPress={() => {
        router.push({ pathname: '/house/[code]', params: { code: card.code } });
      }}
      onToggleSaved={() => {
        toggle(card.id);
      }}
    />
  );
});
