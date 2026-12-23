import { featureCodeSchema, listingSortSchema } from '@uplink/contracts';
import { minTouchTarget, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch } from 'react-native';
import { haptics } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { AppText } from '@/ui';
import { setFilter, toggleIn } from '../filters';
import { ChoiceChips } from './choice-chips';
import type { FilterProps } from './filter-props';
import { FilterSection } from './filter-section';

const TourSwitch = ({ filters, onChange }: FilterProps) => {
  const { t } = useTranslation();
  const { color } = useTheme();
  const isOn = filters.hasTour === true;
  const toggle = () => {
    haptics.selection();
    onChange(setFilter(filters, 'hasTour', isOn ? undefined : true));
  };
  return (
    // The whole row toggles, so the target is large; the switch alone is read as one control.
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={t('search.hasTour')}
      accessibilityState={{ checked: isOn }}
      onPress={toggle}
      style={styles.row}
      testID="filter-has-tour"
    >
      <AppText style={styles.label}>{t('search.hasTour')}</AppText>
      <Switch
        value={isOn}
        onValueChange={toggle}
        trackColor={{ true: color.accent, false: color.lineStrong }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    </Pressable>
  );
};

/** Features, the 360° switch and the order of the results. */
export const FeatureFilters = ({ filters, onChange }: FilterProps) => {
  const { t } = useTranslation();
  return (
    <>
      <FilterSection title={t('search.features')}>
        <ChoiceChips
          label={t('search.features')}
          choices={featureCodeSchema.options.map((code) => ({
            value: code,
            label: t(`search.feature.${code}`),
          }))}
          isSelected={(code) => filters.features?.includes(code) ?? false}
          onPress={(code) => {
            onChange(setFilter(filters, 'features', toggleIn(filters.features, code)));
          }}
        />
      </FilterSection>
      <TourSwitch filters={filters} onChange={onChange} />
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
    </>
  );
};

const styles = StyleSheet.create({
  row: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  label: { flex: 1 },
});
