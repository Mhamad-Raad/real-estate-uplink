import { space } from '@uplink/design-tokens';
import { formatMoney } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { AppText } from './app-text';
import { describePrice, type Price } from './price';
import { PriceText } from './price-text';
import { SavingsChip } from './savings-chip';

type PriceTagProps = { readonly price: Price };

export const PriceTag = ({ price }: PriceTagProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const { ours, official, installments } = describePrice(price, locale, t);
  const label = [
    official && `${t('price.official')}: ${official}`,
    `${t('price.throughUs')}: ${ours}`,
    price.discount && t('price.savings', { amount: formatMoney(price.discount.savings, locale) }),
    installments,
  ];
  return (
    <View accessible accessibilityLabel={label.filter(Boolean).join('. ')} style={styles.tag}>
      <View style={styles.row}>
        <PriceText>{ours}</PriceText>
        {official && (
          <AppText variant="caption" tone="text3" style={styles.official}>
            {official}
          </AppText>
        )}
      </View>
      {installments && (
        <AppText variant="caption" tone="text2">
          {installments}
        </AppText>
      )}
      {price.discount && <SavingsChip amount={price.discount.savings} />}
    </View>
  );
};

const styles = StyleSheet.create({
  tag: { gap: space[1] },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[2] },
  official: { textDecorationLine: 'line-through' },
});
