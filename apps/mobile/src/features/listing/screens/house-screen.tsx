import { isUplinkApiError, useListing } from '@uplink/api-client';
import { listingCodeSchema } from '@uplink/contracts';
import { screenPadding, space } from '@uplink/design-tokens';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEndFlight } from '@/features/photo-flight';
import { createStyles } from '@/lib/theme';
import { Button, EmptyState, ErrorState, OfflineBanner } from '@/ui';
import { HousePage, type HouseNavigation } from '../house-page';
import { HouseSkeleton } from '../house-skeleton';

const failureKind = (error: unknown) => {
  if (!isUplinkApiError(error)) return 'failed';
  if (error.code === 'NOT_FOUND' || error.code === 'VALIDATION_FAILED') return 'missing';
  return error.code === 'NETWORK' ? 'offline' : 'failed';
};

/** The message screens of the house page: not found, or failed (maybe offline) with a retry. */
const Message = ({
  kind,
  onBack,
  onRetry,
  onBrowse,
}: {
  readonly kind: 'missing' | 'failed' | 'offline';
  readonly onBack: () => void;
  readonly onRetry: () => void;
  readonly onBrowse: () => void;
}) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.message, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <OfflineBanner isForced={kind === 'offline'} />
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
  useEndFlight(code, house.isError);
  if (house.isPending) return <HouseSkeleton />;
  // A house already on screen stays when reading it again fails, unless it is gone.
  if (house.isError && (!house.data || failureKind(house.error) === 'missing')) {
    return (
      <Message
        kind={failureKind(house.error)}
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

type Router = ReturnType<typeof useRouter>;

const houseNavigation = (router: Router, code: string) => ({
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
});

export const HouseScreen = () => {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code: string }>();
  const parsed = listingCodeSchema.safeParse(code);
  // A link with a broken code never reaches the API.
  if (!parsed.success) {
    const navigation = houseNavigation(router, '');
    return (
      <Message
        kind="missing"
        onBack={navigation.onBack}
        onBrowse={navigation.onBrowse}
        onRetry={navigation.onBack}
      />
    );
  }
  return <HouseLoader code={parsed.data} navigation={houseNavigation(router, parsed.data)} />;
};

const useStyles = createStyles(({ color }) => ({
  message: {
    flex: 1,
    justifyContent: 'center',
    gap: space[4],
    paddingHorizontal: screenPadding,
    backgroundColor: color.bg,
  },
}));
