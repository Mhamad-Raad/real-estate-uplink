import { useListing } from '@uplink/api-client';
import type { MapPin } from '@uplink/contracts';
import { radius, space } from '@uplink/design-tokens';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { readFailure } from '@/lib/read-failure';
import { AppText, Button, Glass, IconButton, ListingCardSkeleton } from '@/ui';
import { ResultCard } from './result-card';

type PinSheetProps = {
  readonly pin: MapPin;
  /** Every house at the pin's point, itself too. */
  readonly together: readonly MapPin[];
  readonly onSelect: (id: string) => void;
  readonly onClose: () => void;
};

/** The house behind the pin: its card, or why there is none. */
const PinHouse = ({ code }: { readonly code: string }) => {
  const { t } = useTranslation();
  const listing = useListing(code);
  if (listing.isPending) return <ListingCardSkeleton />;
  // A house that is gone cannot be opened, even when its card was loaded before.
  if (listing.isError && readFailure(listing.error) === 'missing') {
    return (
      <AppText tone="text2" style={styles.message}>
        {t('search.pinGone')}
      </AppText>
    );
  }
  // A card already shown stays when reading it again fails.
  if (listing.data) return <ResultCard card={listing.data} size="compact" />;
  return (
    <View style={styles.failed}>
      <AppText tone="text2" style={styles.message}>
        {t('states.errorTitle')}
      </AppText>
      <Button
        variant="secondary"
        label={t('actions.retry')}
        onPress={() => {
          void listing.refetch();
        }}
      />
    </View>
  );
};

/** Steps through houses that share one point, round and round, as the map cannot part them. */
const PinSteps = ({ pin, together, onSelect }: Omit<PinSheetProps, 'onClose'>) => {
  const { t } = useTranslation();
  const place = together.findIndex(({ id }) => id === pin.id);
  const step = (by: number) => () => {
    const next = together.at((place + by) % together.length);
    if (next) onSelect(next.id);
  };
  return (
    <View style={styles.steps}>
      <IconButton
        icon="back"
        label={t('search.previousPin')}
        onPress={step(-1)}
        testID="pin-previous"
      />
      <AppText tone="text2" style={styles.place} accessibilityLiveRegion="polite">
        {t('search.pinPlace', {
          current: formatNumber(place + 1),
          total: formatNumber(together.length),
        })}
      </AppText>
      <IconButton icon="forward" label={t('search.nextPin')} onPress={step(1)} testID="pin-next" />
    </View>
  );
};

/** The house card a tapped pin raises from the bottom of the map. */
export const PinSheet = ({ pin, together, onSelect, onClose }: PinSheetProps) => {
  const { t } = useTranslation();
  return (
    <Glass level="sheet" radius={radius.sheet} style={styles.sheet}>
      <View style={styles.top}>
        {together.length > 1 && <PinSteps pin={pin} together={together} onSelect={onSelect} />}
        <IconButton icon="close" label={t('actions.close')} onPress={onClose} testID="pin-close" />
      </View>
      <View testID="pin-sheet">
        <PinHouse key={pin.id} code={pin.code} />
      </View>
    </Glass>
  );
};

const styles = StyleSheet.create({
  sheet: { gap: space[2], padding: space[3] },
  top: { flexDirection: 'row', justifyContent: 'flex-end', gap: space[2] },
  steps: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  place: { flexShrink: 1, textAlign: 'center' },
  failed: { gap: space[3] },
  message: { textAlign: 'center', paddingBottom: space[3] },
});
