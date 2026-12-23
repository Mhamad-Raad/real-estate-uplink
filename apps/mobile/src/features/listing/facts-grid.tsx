import { radius, space } from '@uplink/design-tokens';
import { View } from 'react-native';
import { createStyles } from '@/lib/theme';
import { AppText, Icon } from '@/ui';
import type { HouseFact } from './house-facts';

/** Two facts a row; each cell reads as one stop for screen readers ("Bedrooms, 3"). */
export const FactsGrid = ({ facts }: { readonly facts: readonly HouseFact[] }) => {
  const styles = useStyles();
  return (
    <View style={styles.grid}>
      {facts.map(({ key, icon, label, value }) => (
        <View key={key} accessible accessibilityLabel={`${label}, ${value}`} style={styles.cell}>
          <Icon name={icon} tone="accent" />
          <View style={styles.words}>
            <AppText variant="caption" tone="text3">
              {label}
            </AppText>
            <AppText variant="bodyStrong">{value}</AppText>
          </View>
        </View>
      ))}
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  cell: {
    flexGrow: 1,
    flexBasis: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[3],
    borderRadius: radius.input,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.line,
  },
  words: { flex: 1 },
}));
