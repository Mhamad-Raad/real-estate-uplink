import { SEARCH_TEXT_LENGTH } from '@uplink/contracts';
import { radius, screenPadding, space } from '@uplink/design-tokens';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/lib/theme';
import {
  AppText,
  Button,
  ErrorState,
  KeyboardRoom,
  LogoGridLoader,
  OfflineBanner,
  TextField,
} from '@/ui';
import { AreaFilter } from '../components/area-filter';
import { DealFilters } from '../components/deal-filters';
import { FactsFilters } from '../components/facts-filters';
import { FeatureFilters } from '../components/feature-filters';
import { PriceFilter } from '../components/price-filter';
import { useCurrentCity } from '../current-city';
import { useCityFilters } from '../filter-store';
import type { FilterProps } from '../components/filter-props';
import { SortFilter } from '../components/sort-filter';
import { clearFilters, committed, setFilter, type SearchFilters } from '../filters';
import { useMatchCount } from '../use-match-count';

const isIos = Platform.OS === 'ios';

/** "Show 12 houses"; plain words while counting, and a plain "none" for zero in every language. */
const showLabel = (count: number | undefined, t: ReturnType<typeof useTranslation>['t']) => {
  if (count === undefined) return t('search.show');
  if (count === 0) return t('search.noMatchTitle');
  return t('search.showCount', { houses: t('units.houses', { count }) });
};

/** Puts the draft in place and shows the results. */
const useShowResults = (cityId: string) => {
  const router = useRouter();
  const { setFilters } = useCityFilters(cityId);
  return (draft: SearchFilters) => {
    setFilters(committed(draft));
    // From Results the sheet just closes; from Home it opens Results in its place.
    router.dismissTo('/results');
  };
};

const ShowButton = ({ cityId, draft }: { cityId: string; draft: SearchFilters }) => {
  const { t } = useTranslation();
  const show = useShowResults(cityId);
  const count = useMatchCount(cityId, draft);
  return (
    <Button
      label={showLabel(count, t)}
      onPress={() => {
        show(draft);
      }}
    />
  );
};

const SheetHeader = ({ onClear }: { readonly onClear: () => void }) => {
  const { t } = useTranslation();
  const styles = useStyles();
  // On iOS the sheet sizes its scroll view itself, and only leaves room for one real view in
  // front of it: the header must not be flattened into its children.
  return (
    <View collapsable={false}>
      {/* Only iOS draws a grabber itself. */}
      {!isIos && <View style={styles.grabber} />}
      <View style={styles.header}>
        <AppText variant="title2" accessibilityRole="header" style={styles.title}>
          {t('search.title')}
        </AppText>
        <Button variant="ghost" label={t('search.clearAll')} onPress={onClear} />
      </View>
    </View>
  );
};

const SearchText = ({ filters, onChange, onSubmit }: FilterProps & { onSubmit: () => void }) => {
  const { t } = useTranslation();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  return (
    <TextField
      label={t('search.textLabel')}
      placeholder={t('search.placeholder')}
      value={filters.q ?? ''}
      maxLength={SEARCH_TEXT_LENGTH}
      autoFocus={focus === 'text'}
      returnKeyType="search"
      onChangeText={(text) => {
        onChange(setFilter(filters, 'q', text === '' ? undefined : text));
      }}
      onSubmitEditing={onSubmit}
      testID="search-text"
    />
  );
};

const SheetBody = ({ cityId }: { cityId: string }) => {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const show = useShowResults(cityId);
  const { filters } = useCityFilters(cityId);
  // The sheet works on a copy; nothing changes until Show.
  const [draft, setDraft] = useState(filters);
  // iOS stretches the scroll view under the Show bar, so its end needs room for the bar.
  const [barHeight, setBarHeight] = useState(0);
  const props = { filters: draft, onChange: setDraft };
  return (
    <View style={styles.sheet}>
      <SheetHeader
        onClear={() => {
          setDraft(clearFilters(draft));
        }}
      />
      <KeyboardRoom>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={[styles.content, isIos && { paddingBottom: barHeight + space[6] }]}
          testID="search-sheet"
        >
          <OfflineBanner />
          <SearchText
            {...props}
            onSubmit={() => {
              show(draft);
            }}
          />
          <DealFilters {...props} />
          <AreaFilter cityId={cityId} {...props} />
          <PriceFilter {...props} />
          <FactsFilters {...props} />
          <FeatureFilters {...props} />
          <SortFilter {...props} />
        </ScrollView>
      </KeyboardRoom>
      <View
        style={[styles.bottom, { paddingBottom: insets.bottom + space[3] }]}
        onLayout={(event) => {
          setBarHeight(event.nativeEvent.layout.height);
        }}
      >
        <ShowButton cityId={cityId} draft={draft} />
      </View>
    </View>
  );
};

/** Search text and every filter in one tall sheet, with a live count on the button. */
export const SearchSheet = () => {
  const styles = useStyles();
  const city = useCurrentCity();
  switch (city.status) {
    case 'loading':
      return (
        <View style={[styles.sheet, styles.centered]}>
          <LogoGridLoader />
        </View>
      );
    case 'error':
      return (
        <View style={[styles.sheet, styles.centered]}>
          <ErrorState onRetry={city.retry} />
        </View>
      );
    case 'ready':
      return <SheetBody cityId={city.city.id} />;
  }
};

const useStyles = createStyles(({ color }) => ({
  sheet: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingTop: isIos ? space[6] : space[4],
    paddingStart: screenPadding,
    paddingEnd: space[2],
  },
  title: { flex: 1 },
  grabber: {
    alignSelf: 'center',
    width: space[10],
    height: space[1],
    marginTop: space[3],
    borderRadius: radius.pill,
    backgroundColor: color.lineStrong,
  },
  content: { gap: space[6], padding: screenPadding, paddingBottom: space[10] },
  bottom: {
    paddingTop: space[3],
    paddingHorizontal: screenPadding,
    borderTopWidth: 1,
    borderTopColor: color.line,
    backgroundColor: color.bgRaised,
  },
}));
