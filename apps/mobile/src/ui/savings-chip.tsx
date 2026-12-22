import { radius, space } from '@uplink/design-tokens';
import type { Money } from '@uplink/contracts';
import { formatMoney } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';

export const SavingsChip = ({ amount }: { readonly amount: Money }) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <View style={styles.chip}>
      <AppText variant="caption" tone="success">
        {t('price.savings', { amount: formatMoney(amount, locale) })}
      </AppText>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.chip,
    backgroundColor: color.successSoft,
  },
}));
