import type { FeatureCode } from '@uplink/contracts';
import { radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { createStyles } from '@/lib/theme';
import { AppText } from '@/ui';

/** What the house has, as labels. They look like chips but are not buttons. */
export const FeatureChips = ({ features }: { readonly features: readonly FeatureCode[] }) => {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      {features.map((feature) => (
        <View key={feature} style={styles.chip}>
          <AppText variant="caption" tone="text2">
            {t(`listing.features.${feature}`)}
          </AppText>
        </View>
      ))}
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  chip: {
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: space[4],
    borderRadius: radius.chip,
    backgroundColor: color.surface2,
  },
}));
