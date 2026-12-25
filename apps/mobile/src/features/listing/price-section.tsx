import type { PublicPrice } from '@uplink/contracts';
import { radius, space } from '@uplink/design-tokens';
import { formatMoney } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { createStyles } from '@/lib/theme';
import { AppText, PriceTag, PriceText } from '@/ui';

type Row = { readonly label: string; readonly value: string };

const useTermRows = ({ terms }: PublicPrice): Row[] => {
  const { t } = useTranslation();
  const locale = useLocale();
  switch (terms.kind) {
    case 'cash':
      return [];
    case 'installments':
      return [
        { label: t('listing.plan.down'), value: formatMoney(terms.down, locale) },
        { label: t('listing.plan.monthly'), value: formatMoney(terms.monthly, locale) },
        { label: t('listing.plan.months'), value: t('units.months', { count: terms.months }) },
      ];
    case 'rent':
      return terms.deposit
        ? [{ label: t('listing.rent.deposit'), value: formatMoney(terms.deposit, locale) }]
        : [];
  }
};

/** The official price struck through, ours, the saving, then the plan or the rent deposit. */
export const PriceSection = ({ price }: { readonly price: PublicPrice }) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const rows = useTermRows(price);
  return (
    <View style={styles.card}>
      <PriceTag price={price} />
      {rows.length > 0 && (
        <View style={styles.plan}>
          {price.terms.kind === 'installments' && (
            <AppText variant="title3" accessibilityRole="header">
              {t('listing.plan.title')}
            </AppText>
          )}
          <View style={styles.rows}>
            {rows.map(({ label, value }) => (
              <View
                key={label}
                accessible
                accessibilityLabel={`${label}, ${value}`}
                style={styles.cell}
              >
                <AppText variant="caption" tone="text3">
                  {label}
                </AppText>
                <PriceText tone="text">{value}</PriceText>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  card: {
    gap: space[4],
    padding: space[5],
    borderRadius: radius.card,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.line,
  },
  plan: { gap: space[3] },
  rows: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  cell: {
    // As wide as its amount, so a long price moves to the next row and never breaks in the middle.
    flexGrow: 1,
    minWidth: '28%',
    gap: space[1],
    padding: space[3],
    borderRadius: radius.input,
    backgroundColor: color.surface2,
  },
}));
