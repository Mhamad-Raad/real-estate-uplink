import { radius, space } from '@uplink/design-tokens';
import { formatMoney, isolateLtr } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { AppText, Glass, IconButton, PriceText } from '@/ui';
import type { MapPin } from './sample-pins';

type PinCardProps = { readonly pin: MapPin; readonly onClose: () => void };

/** The small card a tapped pin raises. Sample data until the API sends real houses. */
export const PinCard = ({ pin, onClose }: PinCardProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const price = formatMoney(pin.price, locale);
  const details = `${t(`types.${pin.type}`)} · ${t('units.bedrooms', { count: pin.bedrooms })}`;
  return (
    <Glass level="sheet" radius={radius.card} hasText style={styles.card}>
      <View
        accessible
        accessibilityLabel={[price, details, pin.code].join('. ')}
        style={styles.text}
        testID="map-pin-card"
      >
        <PriceText>{price}</PriceText>
        <AppText variant="body" tone="text2">
          {details}
        </AppText>
        <AppText variant="monoLabel" tone="text3" language="en">
          {isolateLtr(pin.code)}
        </AppText>
      </View>
      <IconButton icon="close" label={t('actions.close')} onPress={onClose} />
    </Glass>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    padding: space[4],
  },
  text: { flex: 1, gap: space[1] },
});
