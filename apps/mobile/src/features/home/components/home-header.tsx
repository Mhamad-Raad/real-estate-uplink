import { radius, screenPadding, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Chip, Glass, Icon, OfflineBanner } from '@/ui';
import { CitySwitcher } from '@/features/onboarding';
import { useCityFilters } from '@/features/search';
import { applyQuick, isQuickOn, QUICK_FILTERS, type QuickFilter } from '../quick-filters';

type HomeHeaderProps = {
  readonly cityId: string;
  readonly onSearchPress: () => void;
  readonly onQuickFilter: () => void;
};

const QUICK_WORDS = {
  buy: 'deal.buy',
  rent: 'deal.rent',
  installments: 'deal.installments',
  house: 'types.house',
  apartment: 'types.apartment',
  farm: 'types.farm',
  tour: 'search.tourChip',
} as const satisfies Record<QuickFilter, string>;

/** Shortcuts that set one filter and open Results. */
const QuickChips = ({ cityId, onQuickFilter }: Omit<HomeHeaderProps, 'onSearchPress'>) => {
  const { t } = useTranslation();
  const { filters, setFilters } = useCityFilters(cityId);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={t('home.quick')}
      contentContainerStyle={styles.chips}
      style={styles.chipScroll}
    >
      {QUICK_FILTERS.map((quick) => (
        <Chip
          key={quick}
          label={t(QUICK_WORDS[quick])}
          isActive={isQuickOn(filters, quick)}
          onPress={() => {
            setFilters(applyQuick(filters, quick));
            onQuickFilter();
          }}
          testID={`home-quick-${quick}`}
        />
      ))}
    </ScrollView>
  );
};

/** The city switch as the title, the search field and the quick chips. */
export const HomeHeader = ({ cityId, onSearchPress, onQuickFilter }: HomeHeaderProps) => {
  const { t } = useTranslation();
  return (
    <View style={styles.header}>
      <CitySwitcher size="large" />
      <Pressable
        accessibilityRole="search"
        accessibilityLabel={t('home.search')}
        onPress={onSearchPress}
        testID="home-search"
      >
        <Glass level="pill" radius={radius.input} hasText style={styles.search}>
          <Icon name="search" tone="text3" />
          <AppText tone="text3" numberOfLines={1} style={styles.searchText}>
            {t('home.search')}
          </AppText>
        </Glass>
      </Pressable>
      <QuickChips cityId={cityId} onQuickFilter={onQuickFilter} />
      <OfflineBanner />
    </View>
  );
};

const styles = StyleSheet.create({
  header: { gap: space[4], paddingBottom: space[2] },
  search: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
  },
  searchText: { flex: 1 },
  // The chips run to the screen edges while the rest keeps the side padding.
  chipScroll: { marginHorizontal: -screenPadding },
  chips: { gap: space[2], paddingHorizontal: screenPadding },
});
