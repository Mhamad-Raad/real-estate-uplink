import { isUplinkApiError, useListing } from '@uplink/api-client';
import { radius, space } from '@uplink/design-tokens';
import { isolateLtr } from '@uplink/i18n';
import { useRef, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useOpenHouse } from '@/features/photo-flight';
import { useLocale } from '@/lib/locale';
import { createStyles } from '@/lib/theme';
import {
  AppText,
  Button,
  ListingCard,
  ListingCardSkeleton,
  PHOTO_CORNER,
  StatusBadge,
  toListingCardData,
} from '@/ui';

type SavedRowProps = {
  readonly code: string;
  readonly onRemove: (code: string) => void;
};

/** A house that is gone or did not load still shows its code, and can be removed. */
const Notice = ({
  code,
  title,
  action,
  onRemove,
}: SavedRowProps & {
  readonly title: string;
  readonly action?: { readonly label: string; readonly onPress: () => void };
}) => {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.notice} testID={`saved-notice-${code}`}>
      <AppText variant="bodyStrong">{title}</AppText>
      <AppText variant="caption" tone="text3" language="en">
        {isolateLtr(code)}
      </AppText>
      <View style={styles.actions}>
        {action && <Button variant="secondary" label={action.label} onPress={action.onPress} />}
        <Button
          variant="ghost"
          label={t('saved.remove')}
          onPress={() => {
            onRemove(code);
          }}
        />
      </View>
    </View>
  );
};

/** One saved house, read fresh, so prices and status are today's. */
export const SavedRow = ({ code, onRemove }: SavedRowProps) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const locale = useLocale();
  const house = useListing(code);
  const openHouse = useOpenHouse();
  const photoRef = useRef<ComponentRef<typeof View>>(null);
  if (house.isPending) return <ListingCardSkeleton />;
  const isGone = isUplinkApiError(house.error) && house.error.code === 'NOT_FOUND';
  // A house already shown stays when reading it again fails, unless it is gone.
  if (house.isError && (isGone || !house.data)) {
    return isGone ? (
      <Notice code={code} title={t('saved.goneTitle')} onRemove={onRemove} />
    ) : (
      <Notice
        code={code}
        title={t('saved.loadFailed')}
        action={{
          label: t('actions.retry'),
          onPress: () => {
            void house.refetch();
          },
        }}
        onRemove={onRemove}
      />
    );
  }
  return (
    <View style={styles.row}>
      <StatusBadge status={house.data.status} />
      <ListingCard
        listing={toListingCardData(house.data, locale)}
        size="compact"
        isSaved
        photoRef={photoRef}
        onPress={() => {
          openHouse(code, {
            photo: house.data.coverPhoto,
            corner: PHOTO_CORNER.compact,
            frame: photoRef,
          });
        }}
        onToggleSaved={() => {
          onRemove(code);
        }}
      />
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  row: { gap: space[2] },
  notice: {
    gap: space[2],
    padding: space[4],
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
}));
