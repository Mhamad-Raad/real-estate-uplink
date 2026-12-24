import { listingSortSchema } from '@uplink/contracts';
import { useTranslation } from 'react-i18next';
import { ChoiceChips } from './choice-chips';
import type { FilterProps } from './filter-props';
import { FilterSection } from './filter-section';

/** The order of the results. */
export const SortFilter = ({ filters, onChange }: FilterProps) => {
  const { t } = useTranslation();
  return (
    <FilterSection title={t('search.sort')}>
      <ChoiceChips
        label={t('search.sort')}
        choices={listingSortSchema.options.map((sort) => ({
          value: sort,
          label: t(`search.sortBy.${sort}`),
        }))}
        isSelected={(sort) => sort === filters.sort}
        onPress={(sort) => {
          onChange({ ...filters, sort });
        }}
        testID="filter-sort"
      />
    </FilterSection>
  );
};
