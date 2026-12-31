import { useSearchListings } from '@uplink/api-client';
import type { ListingCard, ListingFiltersInput } from '@uplink/contracts';
import { screenPadding, space } from '@uplink/design-tokens';
import { FlashList } from '@shopify/flash-list';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { usePullToRefresh } from '@/lib/use-pull-to-refresh';
import { Button, EmptyState, ErrorState, ListingCardSkeleton, LogoGridLoader } from '@/ui';
import { ResultCard } from './result-card';
import { VIEW_TOGGLE_SPACE } from './view-toggle';

const SKELETONS = 4;

type ResultsListProps = {
  readonly query: ListingFiltersInput;
  readonly onClearFilters: () => void;
};

export const NoMatches = ({ onClearFilters }: { readonly onClearFilters: () => void }) => {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t('search.noMatchTitle')}
      body={t('search.noMatchBody')}
      action={{ label: t('search.clearAll'), onPress: onClearFilters }}
    />
  );
};

/** The results, a page at a time, as large cards. */
export const ResultsList = ({ query, onClearFilters }: ResultsListProps) => {
  const { t } = useTranslation();
  const { color } = useTheme();
  const search = useSearchListings(query);
  const pull = usePullToRefresh(search.refetch);
  const cards: ListingCard[] = search.data?.pages.flatMap((page) => page.items) ?? [];

  if (search.isPending) {
    return (
      <View
        accessible
        accessibilityLabel={t('states.loading')}
        accessibilityState={{ busy: true }}
        style={styles.padded}
        testID="results-loading"
      >
        {Array.from({ length: SKELETONS }, (_, index) => (
          <ListingCardSkeleton key={index} />
        ))}
      </View>
    );
  }
  if (search.data === undefined) {
    return (
      <ErrorState
        onRetry={() => {
          void search.refetch();
        }}
      />
    );
  }
  return (
    <FlashList
      data={cards}
      keyExtractor={(card) => card.id}
      renderItem={({ item }) => <ResultCard card={item} />}
      ItemSeparatorComponent={Gap}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<NoMatches onClearFilters={onClearFilters} />}
      ListFooterComponent={<ListFooter search={search} />}
      onEndReached={() => {
        if (search.hasNextPage && !search.isFetchingNextPage && !search.isFetchNextPageError) {
          void search.fetchNextPage();
        }
      }}
      refreshControl={<RefreshControl {...pull} tintColor={color.accent} colors={[color.accent]} />}
      testID="results-list"
    />
  );
};

const Gap = () => <View style={styles.gap} />;

/** A loader while the next page comes, or a retry when it failed. */
const ListFooter = ({ search }: { readonly search: ReturnType<typeof useSearchListings> }) => {
  const { t } = useTranslation();
  if (search.isFetchingNextPage) {
    return (
      <View style={styles.footer}>
        <LogoGridLoader />
      </View>
    );
  }
  if (!search.isFetchNextPageError) return null;
  return (
    <View style={styles.footer}>
      <Button
        variant="secondary"
        label={t('actions.retry')}
        onPress={() => {
          void search.fetchNextPage();
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  padded: { gap: space[4], padding: screenPadding },
  list: {
    paddingHorizontal: screenPadding,
    paddingTop: space[2],
    paddingBottom: VIEW_TOGGLE_SPACE,
  },
  gap: { height: space[5] },
  footer: { alignItems: 'center', paddingVertical: space[6] },
});
