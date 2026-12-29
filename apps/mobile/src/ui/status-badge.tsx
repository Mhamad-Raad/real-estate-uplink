import type { PublicListingStatus } from '@uplink/contracts';
import { radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';
import { Glass } from './glass';

type Shown = Exclude<PublicListingStatus, 'published'>;

const TONE = { reserved: 'warning', sold: 'danger', rented: 'danger' } as const;

const isShown = (status: PublicListingStatus): status is Shown => status !== 'published';

/** Reserved, sold or rented, on a glass pill that reads over any photo. Nothing while on sale. */
export const StatusBadge = ({ status }: { readonly status: PublicListingStatus }) => {
  const styles = useStyles();
  const { t } = useTranslation();
  if (!isShown(status)) return null;
  return (
    <Glass level="pill" radius={radius.pill} hasText style={styles.pill}>
      <AppText variant="caption" tone={TONE[status]}>
        {t(`status.${status}`)}
      </AppText>
    </Glass>
  );
};

const useStyles = createStyles(() => ({
  pill: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: 32,
    paddingHorizontal: space[3],
  },
}));
