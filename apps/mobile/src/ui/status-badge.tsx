import type { PublicListingStatus } from '@uplink/contracts';
import { radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';

type Shown = Exclude<PublicListingStatus, 'published'>;

const TONE = { reserved: 'warning', sold: 'danger', rented: 'danger' } as const;

const isShown = (status: PublicListingStatus): status is Shown => status !== 'published';

/**
 * Reserved, sold or rented. Nothing while on sale. The pill is solid: coloured text on glass is hard to
 * read over a dark photo.
 */
export const StatusBadge = ({ status }: { readonly status: PublicListingStatus }) => {
  const styles = useStyles();
  const { t } = useTranslation();
  if (!isShown(status)) return null;
  return (
    <View style={styles.pill}>
      <AppText variant="caption" tone={TONE[status]}>
        {t(`status.${status}`)}
      </AppText>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  pill: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: 32,
    paddingHorizontal: space[3],
    borderRadius: radius.pill,
    backgroundColor: color.surface,
  },
}));
