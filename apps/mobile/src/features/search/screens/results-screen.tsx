import { useMapPins } from '@uplink/api-client';
import type { City } from '@uplink/contracts';
import { screenPadding, space } from '@uplink/design-tokens';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { leave } from '@/lib/leave';
import { createStyles } from '@/lib/theme';
import { AppText, ErrorState, IconButton, LogoGridLoader, OfflineBanner } from '@/ui';
import { FilterBar } from '../components/filter-bar';
import { ResultsList } from '../components/results-list';
import { ResultsMap } from '../components/results-map';
import { ViewToggle } from '../components/view-toggle';
import { useCurrentCity } from '../current-city';
import { useCityFilters, useFilterStore } from '../filter-store';
import { clearFilters, setFilter, toQuery, type SearchFilters } from '../filters';

type ResultsTopProps = {
  readonly cityId: string;
  readonly count: number | undefined;
  readonly filters: SearchFilters;
  readonly onChange: (filters: SearchFilters) => void;
};

/** Back, the title with the count, and the filter bar. */
const ResultsTop = ({ cityId, count, filters, onChange }: ResultsTopProps) => {
  const { t } = useTranslation();
  const router = useRouter();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.top, { paddingTop: insets.top + space[2] }]}>
      <View style={styles.titleRow}>
        <IconButton
          icon="back"
          label={t('actions.back')}
          onPress={() => {
            // Opened from a link there is nothing to go back to, so Home is the way out.
            leave(router, '/');
          }}
          testID="results-back"
        />
        <View style={styles.title}>
          <AppText variant="title2" accessibilityRole="header" numberOfLines={1}>
            {t('search.results')}
          </AppText>
          <AppText
            variant="caption"
            tone="text3"
            accessibilityLiveRegion="polite"
            testID="results-count"
          >
            {count === undefined ? ' ' : t('units.houses', { count })}
          </AppText>
        </View>
      </View>
      <FilterBar
        cityId={cityId}
        filters={filters}
        onChange={onChange}
        onOpenFilters={() => {
          router.push('/search');
        }}
      />
      <View style={styles.banner}>
        <OfflineBanner />
      </View>
    </View>
  );
};

const ResultsBody = ({ city }: { readonly city: City }) => {
  const styles = useStyles();
  const { filters, setFilters } = useCityFilters(city.id);
  const view = useFilterStore((state) => state.view);
  const setView = useFilterStore((state) => state.setView);
  const dropMapArea = useFilterStore((state) => state.dropMapArea);
  // A part of the map means something only here: a new search from Home looks in the whole city.
  useEffect(() => dropMapArea, [dropMapArea]);
  const query = toQuery(city.id, filters);
  const count = useMapPins(query).data?.length;
  const clear = () => {
    setFilters(clearFilters(filters));
  };
  return (
    <View style={styles.screen}>
      <ResultsTop cityId={city.id} count={count} filters={filters} onChange={setFilters} />
      {view === 'list' ? (
        <ResultsList query={query} onClearFilters={clear} />
      ) : (
        <ResultsMap
          key={city.id}
          city={city}
          query={query}
          onClearFilters={clear}
          onSearchArea={(area) => {
            setFilters(setFilter(filters, 'bbox', area));
          }}
        />
      )}
      <ViewToggle view={view} onChange={setView} />
    </View>
  );
};

/** The houses that match, as a list or on the map, with the filters above them. */
export const ResultsScreen = () => {
  const styles = useStyles();
  const city = useCurrentCity();
  switch (city.status) {
    case 'loading':
      return (
        <View style={[styles.screen, styles.centered]}>
          <LogoGridLoader />
        </View>
      );
    case 'error':
      return (
        <View style={[styles.screen, styles.centered]}>
          <ErrorState onRetry={city.retry} />
        </View>
      );
    case 'ready':
      return <ResultsBody city={city.city} />;
  }
};

const useStyles = createStyles(({ color }) => ({
  screen: { flex: 1, backgroundColor: color.bg },
  centered: { alignItems: 'center', justifyContent: 'center' },
  top: { gap: space[3], paddingBottom: space[3], backgroundColor: color.bg },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[3],
  },
  title: { flex: 1 },
  banner: { paddingHorizontal: screenPadding },
}));
