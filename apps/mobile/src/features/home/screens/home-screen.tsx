import { useHome } from '@uplink/api-client';
import { pickText, type City } from '@uplink/contracts';
import { screenPadding, space } from '@uplink/design-tokens';
import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@/lib/locale';
import { createStyles, useTheme } from '@/lib/theme';
import { EmptyState, ErrorState } from '@/ui';
import { ResultCard, useCurrentCity } from '@/features/search';
import { HomeHeader } from '../components/home-header';
import { FeaturedCarousel, RankedRow } from '../components/home-sections';
import { HomeSkeleton } from '../components/home-skeleton';
import { SectionTitle } from '../components/section-title';
import { homeRows, type HomeRow } from '../home-rows';

const Row = ({ row }: { readonly row: HomeRow }) => {
  switch (row.kind) {
    case 'title':
      return <SectionTitle section={row.section} />;
    case 'carousel':
      return <FeaturedCarousel section={row.section} />;
    case 'ranked':
      return <RankedRow section={row.section} />;
    case 'card':
      return (
        <View style={rowStyles.card}>
          <ResultCard card={row.card} size="compact" />
        </View>
      );
  }
};

const rowStyles = { card: { paddingBottom: space[3] } };

/** What shows under the header when there are no sections to list. */
const HomeStatus = ({ city, home }: { city: City; home: ReturnType<typeof useHome> }) => {
  const { t } = useTranslation();
  const locale = useLocale();
  if (home.isPending) return <HomeSkeleton />;
  if (home.isError) {
    return (
      <ErrorState
        onRetry={() => {
          void home.refetch();
        }}
      />
    );
  }
  return (
    <EmptyState
      title={t('home.emptyTitle')}
      body={t('home.emptyBody', { city: pickText(city.name, locale) })}
    />
  );
};

const CityHome = ({ city, onCityPress }: { city: City; onCityPress: () => void }) => {
  const router = useRouter();
  const locale = useLocale();
  const styles = useStyles();
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const home = useHome(city.id);
  const rows = useMemo(() => (home.data ? homeRows(home.data) : []), [home.data]);
  return (
    <FlashList
      data={rows}
      keyExtractor={(row) => row.key}
      getItemType={(row) => row.kind}
      renderItem={({ item }) => <Row row={item} />}
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{
        ...styles.content,
        paddingTop: (Platform.OS === 'ios' ? 0 : insets.top) + space[6],
      }}
      ListHeaderComponent={
        <HomeHeader
          cityName={pickText(city.name, locale)}
          onCityPress={onCityPress}
          onSearchPress={() => {
            router.push({ pathname: '/search', params: { focus: 'text' } });
          }}
          onQuickFilter={() => {
            router.push('/results');
          }}
        />
      }
      ListEmptyComponent={<HomeStatus city={city} home={home} />}
      refreshControl={
        <RefreshControl
          refreshing={home.isRefetching}
          onRefresh={() => {
            void home.refetch();
          }}
          tintColor={color.accent}
          colors={[color.accent]}
        />
      }
      testID="home-list"
    />
  );
};

/** Home for the current city: its title, search, quick chips and the staff-picked sections. */
export const HomeScreen = () => {
  const router = useRouter();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const city = useCurrentCity();
  // iOS adds the safe area to scrolling screens itself; these two do not scroll.
  const top = { paddingTop: Platform.OS === 'ios' ? insets.top : insets.top + space[2] };
  // The city switch sheet is the city feature's; until it lands, the city screen stands in.
  const openCitySwitch = () => {
    router.push('/city');
  };
  switch (city.status) {
    case 'loading':
      return (
        <View style={[styles.screen, styles.padded, top]}>
          <HomeSkeleton />
        </View>
      );
    case 'error':
      return (
        <View style={[styles.screen, styles.padded, styles.centered, top]}>
          <ErrorState onRetry={city.retry} />
        </View>
      );
    case 'ready':
      return <CityHome city={city.city} onCityPress={openCitySwitch} />;
  }
};

const useStyles = createStyles(({ color }) => ({
  screen: { flex: 1, backgroundColor: color.bg },
  padded: { paddingHorizontal: screenPadding },
  centered: { justifyContent: 'center' },
  content: { paddingHorizontal: screenPadding, paddingBottom: space[10] },
}));
