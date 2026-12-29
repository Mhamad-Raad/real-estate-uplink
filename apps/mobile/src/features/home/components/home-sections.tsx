import type { Home } from '@uplink/contracts';
import { space } from '@uplink/design-tokens';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText } from '@/ui';
import { ResultCard } from '@/features/search';
import { CardRow } from './card-row';

type SectionProps = { readonly section: Home['sections'][number] };

const LARGE_MAX = 380;
const COMPACT_MAX = 360;

/** Featured: large cards that snap. Only the first badge glows, so one thing pulses at a time. */
export const FeaturedCarousel = ({ section }: SectionProps) => {
  const { width } = useWindowDimensions();
  return (
    <CardRow
      cards={section.items}
      width={Math.min(width * 0.8, LARGE_MAX)}
      hasParallax
      renderCard={(card, index, cell) => (
        <ResultCard card={card} isGlowing={index === 0} cell={cell} />
      )}
      testID={`home-carousel-${section.id}`}
    />
  );
};

/** Hot: compact cards with their rank, hottest first. */
export const RankedRow = ({ section }: SectionProps) => {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  return (
    <CardRow
      cards={section.items}
      width={Math.min(width * 0.85, COMPACT_MAX)}
      renderCard={(card, index, cell) => (
        <View style={styles.ranked}>
          <AppText
            variant="monoPrice"
            tone="accent"
            language="en"
            accessibilityLabel={t('home.rank', { rank: index + 1 })}
          >
            {formatNumber(index + 1)}
          </AppText>
          <View style={styles.card}>
            <ResultCard card={card} size="compact" cell={cell} />
          </View>
        </View>
      )}
      testID={`home-ranked-${section.id}`}
    />
  );
};

const styles = StyleSheet.create({
  ranked: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  card: { flex: 1 },
});
