import { useAreas } from '@uplink/api-client';
import { listingSortSchema } from '@uplink/contracts';
import { screenPadding, space } from '@uplink/design-tokens';
import { formatNumber } from '@uplink/i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip } from '@/ui';
import { useFilterLabel } from '../filter-labels';
import { activeFilterKey, activeFilters, removeActive } from '../filters';
import { ChoiceChips } from './choice-chips';
import type { FilterProps } from './filter-props';
import { RemovableChip } from './removable-chip';

type FilterBarProps = FilterProps & {
  readonly cityId: string;
  readonly onOpenFilters: () => void;
};

/** Filters and sort buttons, then every active filter as a chip that removes it. */
export const FilterBar = ({ cityId, filters, onChange, onOpenFilters }: FilterBarProps) => {
  const { t } = useTranslation();
  const areas = useAreas(cityId);
  const label = useFilterLabel(filters, areas.data);
  const active = activeFilters(filters);
  const [isSortOpen, setIsSortOpen] = useState(false);
  return (
    <View style={styles.bar}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        <Chip
          label={
            active.length === 0
              ? t('search.filters')
              : t('search.filtersCount', { number: formatNumber(active.length) })
          }
          isActive={false}
          onPress={onOpenFilters}
          testID="results-filters"
        />
        <Chip
          label={t('search.sortLabel', { sort: t(`search.sortBy.${filters.sort}`) })}
          isActive={isSortOpen}
          onPress={() => {
            setIsSortOpen(!isSortOpen);
          }}
          testID="results-sort"
        />
        {active.map((filter) => (
          <RemovableChip
            key={activeFilterKey(filter)}
            label={label(filter)}
            onRemove={() => {
              onChange(removeActive(filters, filter));
            }}
            testID={`results-chip-${activeFilterKey(filter)}`}
          />
        ))}
      </ScrollView>
      {isSortOpen && (
        <View style={styles.sort}>
          <ChoiceChips
            label={t('search.sort')}
            choices={listingSortSchema.options.map((sort) => ({
              value: sort,
              label: t(`search.sortBy.${sort}`),
            }))}
            isSelected={(sort) => sort === filters.sort}
            onPress={(sort) => {
              setIsSortOpen(false);
              onChange({ ...filters, sort });
            }}
            testID="results-sort-option"
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: { gap: space[3] },
  row: { gap: space[2], paddingHorizontal: screenPadding },
  sort: { paddingHorizontal: screenPadding },
});
