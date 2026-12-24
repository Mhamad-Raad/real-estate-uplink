import { radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass, SegmentedControl } from '@/ui';
import type { ResultsView } from '../filter-store';

type ViewToggleProps = {
  readonly view: ResultsView;
  readonly onChange: (view: ResultsView) => void;
};

/** The floating List | Map switch at the bottom of the results. */
export const ViewToggle = ({ view, onChange }: ViewToggleProps) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dock,
        { bottom: insets.bottom + space[4] + (view === 'map' ? MAP_CREDIT_SPACE : 0) },
      ]}
      testID="results-view-toggle"
    >
      <Glass level="pill" radius={radius.input + space[1]} style={styles.pill}>
        <SegmentedControl<ResultsView>
          label={t('search.view')}
          options={[
            { value: 'list', label: t('search.list') },
            { value: 'map', label: t('search.map') },
          ]}
          value={view}
          onChange={onChange}
        />
      </Glass>
    </View>
  );
};

/** Room under the last result, so the toggle never covers it. */
export const VIEW_TOGGLE_SPACE = 96;

/**
 * On the map the toggle sits above the map data credit, which the licences ask to keep readable.
 * The credit takes two lines on a narrow phone.
 */
export const MAP_CREDIT_SPACE = 52;

const styles = StyleSheet.create({
  dock: { position: 'absolute', start: 0, end: 0, alignItems: 'center' },
  pill: { width: 220, padding: space[1] },
});
