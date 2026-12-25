import { radius, space } from '@uplink/design-tokens';
import { formatMoney } from '@uplink/i18n';
import { Image } from 'expo-image';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { createStyles } from '@/lib/theme';
import { AppText, Badge360, Glass, Icon, PriceText, SavingsChip } from '@/ui';
// Sample photos until the owner's real houses arrive (MEMORY).
import houseAtDusk from '../../../../assets/samples/house-1.jpg';
import whiteHouse from '../../../../assets/samples/house-2.jpg';
import { DoorMarker } from './door-marker';

/** Example amounts for the picture only, in cents. */
const OFFICIAL = { amount: 18_500_000, currency: 'USD' } as const;
const OURS = { amount: 17_600_000, currency: 'USD' } as const;
const SAVED = { amount: OFFICIAL.amount - OURS.amount, currency: 'USD' } as const;

/** A house photo with the 360° badge and a door to the kitchen. */
export const ToursPicture = () => {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.card}>
      <Image source={houseAtDusk} contentFit="cover" style={styles.photo} />
      <View style={styles.badge}>
        <Badge360 />
      </View>
      <View style={styles.door}>
        <DoorMarker room={t('intro.tours.door')} />
      </View>
    </View>
  );
};

/** A photo with a glass card: the official price struck through, ours, and the saving. */
export const PricePicture = () => {
  const styles = useStyles();
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <View style={styles.card}>
      <Image source={whiteHouse} contentFit="cover" style={styles.photo} />
      <Glass level="bar" radius={radius.card - space[2]} hasText style={styles.priceCard}>
        <View style={styles.priceRow}>
          <AppText variant="caption" tone="text2">
            {t('price.official')}
          </AppText>
          <AppText variant="caption" tone="text2" style={styles.struck}>
            {formatMoney(OFFICIAL, locale)}
          </AppText>
        </View>
        <View style={styles.priceRow}>
          <AppText variant="caption">{t('price.throughUs')}</AppText>
          <PriceText>{formatMoney(OURS, locale)}</PriceText>
        </View>
        <SavingsChip amount={SAVED} />
      </Glass>
    </View>
  );
};

type ContactRowProps = {
  readonly icon: ComponentProps<typeof Icon>['name'];
  readonly label: string;
  readonly isMain?: boolean;
};

const ContactRow = ({ icon, label, isMain = false }: ContactRowProps) => {
  const styles = useStyles();
  return (
    <View style={[styles.contactRow, isMain && styles.contactMain]}>
      <View style={[styles.contactIcon, isMain && styles.contactIconMain]}>
        <Icon name={icon} size={18} />
      </View>
      <AppText variant="bodyStrong" tone={isMain ? 'onAccent' : 'text'} style={styles.shrink}>
        {label}
      </AppText>
    </View>
  );
};

/** The three ways to reach us, and the promise that the owner's number stays hidden. */
export const ContactPicture = () => {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={[styles.card, styles.contactCard]}>
      <ContactRow icon="call" label={t('intro.contact.call')} isMain />
      <ContactRow icon="chat" label={t('intro.contact.whatsapp')} />
      <ContactRow icon="callBack" label={t('intro.contact.callBack')} />
      <AppText variant="caption" tone="text3" style={styles.centered}>
        {t('intro.contact.ownerHidden')}
      </AppText>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  card: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: radius.card,
    backgroundColor: color.surface,
  },
  photo: { ...StyleSheet.absoluteFill },
  badge: { position: 'absolute', top: space[4], start: space[4] },
  door: { position: 'absolute', top: '38%', alignSelf: 'center' },
  priceCard: {
    position: 'absolute',
    bottom: space[4],
    start: space[4],
    end: space[4],
    gap: space[2],
    padding: space[4],
  },
  priceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[2],
  },
  struck: { textDecorationLine: 'line-through' },
  contactCard: {
    justifyContent: 'center',
    gap: space[3],
    padding: space[5],
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.bgRaised,
  },
  contactRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface,
  },
  contactMain: { borderColor: color.accent, backgroundColor: color.accent },
  contactIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.chip - 4,
    backgroundColor: color.surface2,
  },
  contactIconMain: { backgroundColor: color.accentDeep },
  shrink: { flexShrink: 1 },
  centered: { textAlign: 'center' },
}));
