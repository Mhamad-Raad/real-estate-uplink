import { color, radius, space } from '@uplink/design-tokens';
import { formatMoney, type Money } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { AppText } from './app-text';

export const SavingsChip = ({ amount }: { readonly amount: Money }) => {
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

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.chip,
    backgroundColor: color.successSoft,
  },
});
