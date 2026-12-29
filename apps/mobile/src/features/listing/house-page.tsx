import { type ListingDetail, pickText } from '@uplink/contracts';
import { screenPadding, space } from '@uplink/design-tokens';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSaved } from '@/features/saved';
import { haptics } from '@/lib/haptics';
import { useLocale } from '@/lib/locale';
import { createStyles } from '@/lib/theme';
import { IconButton, OfflineBanner, TopBar } from '@/ui';
import { ContactBar } from './contact-bar';
import { Description } from './description';
import { FactsGrid } from './facts-grid';
import { FeatureChips } from './feature-chips';
import { houseFacts } from './house-facts';
import { HouseHeading } from './house-heading';
import { HouseMap } from './house-map';
import { PhotoGallery } from './photo-gallery';
import { PriceSection } from './price-section';
import { Section } from './section';
import { SimilarHouses } from './similar-houses';
import { TourDoor, useTourDoor } from './tour-door';

export type HouseNavigation = {
  readonly onBack: () => void;
  readonly onTour: () => void;
  readonly onContact: () => void;
  readonly onOpenHouse: (code: string) => void;
};

const SaveButton = ({ code }: { readonly code: string }) => {
  const { t } = useTranslation();
  const saved = useSaved();
  const isSaved = saved.isSaved(code);
  return (
    <IconButton
      icon={isSaved ? 'heartFilled' : 'heart'}
      tone={isSaved ? 'accent' : 'text'}
      label={t(isSaved ? 'card.unsave' : 'card.save')}
      isSelected={isSaved}
      surface="glass"
      testID="house-save"
      onPress={() => {
        haptics.light();
        saved.toggle(code);
      }}
    />
  );
};

const HouseBody = ({
  house,
  onOpenHouse,
}: { readonly house: ListingDetail } & Pick<HouseNavigation, 'onOpenHouse'>) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const description = pickText(house.description, locale);
  return (
    <>
      <OfflineBanner />
      <HouseHeading {...house} />
      <PriceSection price={house.price} />
      <Section title={t('listing.factsTitle')}>
        <FactsGrid facts={houseFacts(house, locale, t)} />
      </Section>
      <Section title={t('listing.descriptionTitle')}>
        <Description text={description} />
      </Section>
      {house.features.length > 0 && (
        <Section title={t('listing.featuresTitle')}>
          <FeatureChips features={house.features} />
        </Section>
      )}
      <Section title={t('listing.locationTitle')}>
        <HouseMap location={house.location} areaName={pickText(house.area.name, locale)} />
      </Section>
      <SimilarHouses code={house.code} onOpen={onOpenHouse} />
    </>
  );
};

/** The house page: hero photos, price, facts, map, similar houses and the contact bar. */
export const HousePage = ({
  house,
  navigation,
}: {
  readonly house: ListingDetail;
  readonly navigation: HouseNavigation;
}) => {
  const styles = useStyles();
  const locale = useLocale();
  const scrollY = useSharedValue(0);
  const door = useTourDoor(navigation.onTour);
  const [barHeight, setBarHeight] = useState(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  return (
    <View style={styles.page} testID="house-page">
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        // The photo runs under the status bar; the top bar adds the safe area itself.
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: barHeight + space[6] }}
      >
        <PhotoGallery
          code={house.code}
          photos={house.photos}
          status={house.status}
          isSample={house.isSample}
          scrollY={scrollY}
          onWalkInside={house.tour ? door.open : undefined}
        />
        <View style={styles.body}>
          <HouseBody house={house} onOpenHouse={navigation.onOpenHouse} />
        </View>
      </Animated.ScrollView>
      <TopBar
        title={pickText(house.title, locale)}
        scrollY={scrollY}
        onBack={navigation.onBack}
        actions={<SaveButton code={house.code} />}
      />
      <ContactBar code={house.code} onMore={navigation.onContact} onHeight={setBarHeight} />
      {door.doorY !== null && <TourDoor y={door.doorY} onOpened={navigation.onTour} />}
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  page: { flex: 1, backgroundColor: color.bg },
  body: { gap: space[8], paddingHorizontal: screenPadding, paddingTop: space[5] },
}));
