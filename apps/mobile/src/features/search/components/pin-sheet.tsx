import { useListing } from '@uplink/api-client';
import { radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { readFailure } from '@/lib/read-failure';
import { AppText, Button, Glass, IconButton, ListingCardSkeleton } from '@/ui';
import { ResultCard } from './result-card';

type PinSheetProps = { readonly code: string; readonly onClose: () => void };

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

/** The house card a tapped pin raises from the bottom of the map. */
export const PinSheet = ({ code, onClose }: PinSheetProps) => {
  const { t } = useTranslation();
  return (
    <Glass level="sheet" radius={radius.sheet} style={styles.sheet}>
      <View style={styles.close}>
        <IconButton icon="close" label={t('actions.close')} onPress={onClose} testID="pin-close" />
      </View>
      <View testID="pin-sheet">
        <PinHouse code={code} />
      </View>
    </Glass>
  );
};

const styles = StyleSheet.create({
  sheet: { gap: space[2], padding: space[3] },
  close: { alignItems: 'flex-end' },
  failed: { gap: space[3] },
  message: { textAlign: 'center', paddingBottom: space[3] },
});
