import { isUplinkApiError, useListing } from '@uplink/api-client';
import { radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Glass, IconButton, ListingCardSkeleton } from '@/ui';
import { ResultCard } from './result-card';

type PinSheetProps = { readonly code: string; readonly onClose: () => void };

/** The house card a tapped pin raises from the bottom of the map. */
export const PinSheet = ({ code, onClose }: PinSheetProps) => {
  const { t } = useTranslation();
  const listing = useListing(code);
  return (
    <Glass level="sheet" radius={radius.sheet} style={styles.sheet}>
      <View style={styles.close}>
        <IconButton icon="close" label={t('actions.close')} onPress={onClose} testID="pin-close" />
      </View>
      <View testID="pin-sheet">
        {listing.isPending && <ListingCardSkeleton />}
        {listing.isError &&
          (isUplinkApiError(listing.error) && listing.error.code === 'NOT_FOUND' ? (
            <AppText tone="text2" style={styles.message}>
              {t('search.pinGone')}
            </AppText>
          ) : (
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
          ))}
        {listing.data && <ResultCard card={listing.data} size="compact" />}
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
