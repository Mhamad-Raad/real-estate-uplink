import type { ListingCard as ListingCardContract } from '@uplink/contracts';
import { radius, space } from '@uplink/design-tokens';
import { formatArea } from '@uplink/i18n';
import { Image, type ImageProps } from 'expo-image';
import type { ComponentRef, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { haptics } from '@/lib/haptics';
import { useLocale } from '@/lib/locale';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';
import { Badge360 } from './badge-360';
import { FactsRow } from './facts-row';
import { Glass } from './glass';
import { IconButton } from './icon-button';
import { ParallaxPhoto } from './parallax-photo';
import { describePrice } from './price';
import { PriceTag } from './price-tag';

/** A card from the API, with its title and area already in the app's language. */
export type ListingCardData = Pick<ListingCardContract, 'facts' | 'price' | 'hasTour'> & {
  readonly title: string;
  readonly area: string;
  readonly photo: NonNullable<ImageProps['source']>;
};

type ListingCardProps = {
  readonly listing: ListingCardData;
  readonly size?: 'large' | 'compact';
  readonly isSaved: boolean;
  readonly isGlowing?: boolean;
  /** The frame around the photo, for a transition that starts from it. */
  readonly photoRef?: Ref<ComponentRef<typeof View>> | undefined;
  /** Large cards in a carousel: how far the photo lags behind its card. */
  readonly photoShift?: SharedValue<number> | undefined;
  readonly onPress: () => void;
  readonly onToggleSaved: () => void;
};

/** One sentence for screen readers, so a card is one stop and not ten. */
const useCardLabel = ({ title, area, facts, price, hasTour }: ListingCardData) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const { ours, installments } = describePrice(price, locale, t);
  const parts = [
    title,
    area,
    ours,
    installments,
    facts.bedrooms !== undefined && t('units.bedrooms', { count: facts.bedrooms }),
    facts.bathrooms !== undefined && t('units.bathrooms', { count: facts.bathrooms }),
    formatArea(facts.sizeM2, locale),
    hasTour && t('card.hasTour'),
  ];
  return parts.filter(Boolean).join(', ');
};

const SaveButton = ({
  isSaved,
  onToggle,
  surface,
}: {
  readonly isSaved: boolean;
  readonly onToggle: () => void;
  readonly surface: 'glass' | 'none';
}) => {
  const { t } = useTranslation();
  return (
    <IconButton
      icon={isSaved ? 'heartFilled' : 'heart'}
      tone={isSaved ? 'accent' : 'text'}
      label={t(isSaved ? 'card.unsave' : 'card.save')}
      isSelected={isSaved}
      surface={surface}
      onPress={() => {
        haptics.light();
        onToggle();
      }}
    />
  );
};

type LargeBodyProps = Pick<ListingCardProps, 'listing' | 'photoRef' | 'photoShift'> & {
  readonly isGlowing: boolean;
};

const LargeBody = ({ listing, isGlowing, photoRef, photoShift }: LargeBodyProps) => {
  const styles = useStyles();
  return (
    <>
      <View ref={photoRef} collapsable={false} style={styles.largePhoto}>
        {photoShift ? (
          <ParallaxPhoto source={listing.photo} shift={photoShift} />
        ) : (
          <Image source={listing.photo} contentFit="cover" transition={160} style={styles.fill} />
        )}
      </View>
      <View style={styles.shape} />
      {listing.hasTour && (
        <View style={styles.badge}>
          <Badge360 isGlowing={isGlowing} />
        </View>
      )}
      <View style={styles.largeText}>
        <Glass level="bar" radius={radius.card - space[2]} hasText style={styles.panel}>
          <View>
            <AppText variant="title3" numberOfLines={2}>
              {listing.title}
            </AppText>
            <AppText variant="caption" tone="text2" numberOfLines={1}>
              {listing.area}
            </AppText>
          </View>
          <FactsRow {...listing.facts} />
          <PriceTag price={listing.price} />
        </Glass>
      </View>
    </>
  );
};

const CompactBody = ({ listing, photoRef }: Pick<ListingCardProps, 'listing' | 'photoRef'>) => {
  const styles = useStyles();
  return (
    <View style={styles.compactRow}>
      <View ref={photoRef} collapsable={false} style={styles.smallPhoto}>
        <Image source={listing.photo} contentFit="cover" transition={160} style={styles.fill} />
      </View>
      <View style={styles.compactText}>
        <View style={styles.besideHeart}>
          <AppText variant="title3" numberOfLines={2}>
            {listing.title}
          </AppText>
          <AppText variant="caption" tone="text3" numberOfLines={1}>
            {listing.area}
          </AppText>
        </View>
        <FactsRow {...listing.facts} />
        <PriceTag price={listing.price} />
      </View>
    </View>
  );
};

/** The photo's corners, for a transition that starts from the card. */
export const PHOTO_CORNER = { large: radius.card, compact: radius.input } as const;

export const ListingCard = ({
  listing,
  size = 'large',
  isSaved,
  isGlowing = false,
  photoRef,
  photoShift,
  onPress,
  onToggleSaved,
}: ListingCardProps) => {
  const styles = useStyles();
  const label = useCardLabel(listing);
  const isLarge = size === 'large';
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [
          styles.card,
          isLarge ? styles.large : styles.compact,
          pressed && styles.pressed,
        ]}
      >
        {isLarge ? (
          <LargeBody
            listing={listing}
            isGlowing={isGlowing}
            photoRef={photoRef}
            photoShift={photoShift}
          />
        ) : (
          <CompactBody listing={listing} photoRef={photoRef} />
        )}
      </Pressable>
      {/* Beside the card and not inside it, so screen readers can reach it. */}
      <View style={isLarge ? styles.largeHeart : styles.compactHeart}>
        <SaveButton
          isSaved={isSaved}
          onToggle={onToggleSaved}
          surface={isLarge ? 'glass' : 'none'}
        />
      </View>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  card: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: color.surface },
  pressed: { opacity: 0.85 },
  // The empty shape and the text share one place, so the card is 4:5 but grows with large text.
  large: { flexDirection: 'row' },
  shape: { width: '100%', aspectRatio: 4 / 5, alignSelf: 'flex-start' },
  largeText: {
    width: '100%',
    marginStart: '-100%',
    justifyContent: 'flex-end',
    padding: space[2],
    paddingTop: space[18],
  },
  largePhoto: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
  badge: { position: 'absolute', top: space[4], start: space[4] },
  largeHeart: { position: 'absolute', top: space[3], end: space[3] },
  panel: { gap: space[2], padding: space[4] },
  compact: { padding: space[3], borderWidth: 1, borderColor: color.line },
  compactRow: { flexDirection: 'row', gap: space[4] },
  smallPhoto: { width: 112, height: 112, borderRadius: radius.input, overflow: 'hidden' },
  compactText: { flex: 1, gap: space[2] },
  besideHeart: { paddingEnd: space[10] },
  compactHeart: { position: 'absolute', top: space[1], end: space[1] },
}));
