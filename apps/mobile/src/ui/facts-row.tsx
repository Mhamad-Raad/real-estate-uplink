import { space } from '@uplink/design-tokens';
import type { ListingCard } from '@uplink/contracts';
import { formatArea, formatNumber } from '@uplink/i18n';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { AppText } from './app-text';
import { Icon, type IconName } from './icon';

/** Farms may have no bedrooms or bathrooms; then they are left out. */
export type Facts = ListingCard['facts'];

const Fact = ({ icon, text }: { readonly icon: IconName; readonly text: string }) => (
  <View style={styles.fact}>
    <Icon name={icon} size={16} tone="text2" />
    <AppText variant="caption" tone="text2">
      {text}
    </AppText>
  </View>
);

/** Bedrooms, bathrooms and size. The card around it says them in words for screen readers. */
export const FactsRow = ({ bedrooms, bathrooms, sizeM2 }: Facts) => {
  const locale = useLocale();
  return (
    <View style={styles.row}>
      {bedrooms !== undefined && <Fact icon="bed" text={formatNumber(bedrooms)} />}
      {bathrooms !== undefined && <Fact icon="bath" text={formatNumber(bathrooms)} />}
      <Fact icon="size" text={formatArea(sizeM2, locale)} />
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[4], rowGap: space[1] },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
});
