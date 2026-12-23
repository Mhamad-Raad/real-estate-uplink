import { isUplinkApiError, useListing } from '@uplink/api-client';
import { listingCodeSchema } from '@uplink/contracts';
import { screenPadding } from '@uplink/design-tokens';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/lib/theme';
import { Button, EmptyState, ErrorState } from '@/ui';
import { HousePage, type HouseNavigation } from '../house-page';
import { HouseSkeleton } from '../house-skeleton';

const isMissing = (error: unknown) =>
  isUplinkApiError(error) && (error.code === 'NOT_FOUND' || error.code === 'VALIDATION_FAILED');

/** The message screens of the house page: not found, or failed with a retry. */
const Message = ({
  kind,
  onBack,
  onRetry,
  onBrowse,
}: {
  readonly kind: 'missing' | 'failed';
  readonly onBack: () => void;
  readonly onRetry: () => void;
  readonly onBrowse: () => void;
}) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.message, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {kind === 'missing' ? (
        <EmptyState
          title={t('listing.notFoundTitle')}
          body={t('listing.notFoundBody')}
          action={{ label: t('listing.browse'), onPress: onBrowse }}
        />
      ) : (
        <ErrorState onRetry={onRetry} />
      )}
      <Button variant="ghost" label={t('actions.back')} onPress={onBack} />
    </View>
  );
};

const HouseLoader = ({
  code,
  navigation,
}: {
  readonly code: string;
  readonly navigation: HouseNavigation & { readonly onBrowse: () => void };
}) => {
  const house = useListing(code);
  if (house.isPending) return <HouseSkeleton />;
  if (house.isError) {
    return (
      <Message
        kind={isMissing(house.error) ? 'missing' : 'failed'}
        onBack={navigation.onBack}
        onBrowse={navigation.onBrowse}
        onRetry={() => {
          void house.refetch();
        }}
      />
    );
  }
  return <HousePage house={house.data} navigation={navigation} />;
};

export const HouseScreen = () => {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code: string }>();
  const parsed = listingCodeSchema.safeParse(code);
  const navigation = {
    onBack: () => {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    },
    onBrowse: () => {
      router.navigate('/');
    },
    onTour: () => {
      router.push({ pathname: '/house/[code]/tour', params: { code } });
    },
    onContact: () => {
      router.push({ pathname: '/contact', params: { code } });
    },
    onOpenHouse: (next: string) => {
      router.push({ pathname: '/house/[code]', params: { code: next } });
    },
  };
  // A link with a broken code never reaches the API.
  if (!parsed.success) {
    return (
      <Message
        kind="missing"
        onBack={navigation.onBack}
        onBrowse={navigation.onBrowse}
        onRetry={navigation.onBack}
      />
    );
  }
  return <HouseLoader code={parsed.data} navigation={navigation} />;
};

const useStyles = createStyles(({ color }) => ({
  message: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: screenPadding,
    backgroundColor: color.bg,
  },
}));
