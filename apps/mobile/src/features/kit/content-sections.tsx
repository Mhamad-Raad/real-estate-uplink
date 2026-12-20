import {
  radius,
  space,
  typography,
  type GlassLevel,
  type TextVariant,
} from '@uplink/design-tokens';
import { formatMoney } from '@uplink/i18n';
import { Image } from 'expo-image';
import { useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { BlurTargetView } from 'expo-blur';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import {
  AppText,
  Badge360,
  Card,
  EmptyState,
  ErrorState,
  SuccessState,
  Glass,
  ListingCard,
  ListingCardSkeleton,
  LogoGridLoader,
  OfflineBanner,
  PriceTag,
} from '@/ui';
import whiteHouse from '../../../assets/samples/house-2.jpg';
import { sampleListings } from './samples';
import { Section } from './section';

const LEVELS: readonly GlassLevel[] = ['bar', 'pill', 'sheet', 'clear'];
const VARIANTS = Object.keys(typography.latin) as TextVariant[];

const Type = () => {
  const { t } = useTranslation();
  const price = formatMoney({ amount: 12_000_000, currency: 'USD' }, useLocale());
  return (
    <Section name="Type">
      {VARIANTS.map((variant) => (
        <AppText key={variant} variant={variant}>
          {variant === 'monoPrice' ? price : t('language.title')}
        </AppText>
      ))}
    </Section>
  );
};

const GlassLevels = () => {
  const photo = useRef<ComponentRef<typeof View>>(null);
  return (
    <Section name="Glass, Badge360">
      <View style={styles.stage}>
        <BlurTargetView ref={photo} style={StyleSheet.absoluteFill}>
          <Image source={whiteHouse} contentFit="cover" style={StyleSheet.absoluteFill} />
        </BlurTargetView>
        {LEVELS.map((level) => (
          <Glass
            key={level}
            level={level}
            radius={radius.input}
            blurTarget={photo}
            hasText
            style={styles.pane}
          >
            <AppText variant="bodyStrong" language="en">
              {level}
            </AppText>
          </Glass>
        ))}
        <Badge360 />
      </View>
    </Section>
  );
};

const Listings = () => {
  const listings = sampleListings(useLocale());
  const [saved, setSaved] = useState<ReadonlySet<number>>(new Set([1]));
  const toggle = (index: number) => {
    const next = new Set(saved);
    if (!next.delete(index)) next.add(index);
    setSaved(next);
  };
  const card = (index: number, size: 'large' | 'compact') => {
    const listing = listings[index];
    return (
      listing && (
        <ListingCard
          key={`${size}-${index}`}
          listing={listing}
          size={size}
          isGlowing={size === 'large' && index === 0}
          isSaved={saved.has(index)}
          onPress={() => undefined}
          onToggleSaved={() => {
            toggle(index);
          }}
        />
      )
    );
  };
  return (
    <>
      <Section name="ListingCard large">{[0, 1].map((index) => card(index, 'large'))}</Section>
      <Section name="ListingCard compact, Skeleton">
        {[0, 1, 2].map((index) => card(index, 'compact'))}
        <ListingCardSkeleton />
      </Section>
      <Section name="Card, PriceTag, SavingsChip">
        {listings.map((listing, index) => (
          <Card key={listing.title} isFeatured={index === 0}>
            <PriceTag price={listing.price} />
          </Card>
        ))}
      </Section>
    </>
  );
};

const States = () => (
  <Section name="OfflineBanner, EmptyState, ErrorState, SuccessState, LogoGridLoader">
    <OfflineBanner isForced />
    <EmptyState />
    <ErrorState onRetry={() => undefined} />
    <SuccessState />
    <View style={styles.loader}>
      <LogoGridLoader size={56} />
    </View>
  </Section>
);

export const ContentSections = () => (
  <>
    <Listings />
    <GlassLevels />
    <States />
    <Type />
  </>
);

const styles = StyleSheet.create({
  stage: { gap: space[3], padding: space[5], borderRadius: radius.card, overflow: 'hidden' },
  pane: { padding: space[4] },
  loader: { alignItems: 'center' },
});
