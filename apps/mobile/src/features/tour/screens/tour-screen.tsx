import { useTour } from '@uplink/api-client';
import { listingCodeSchema } from '@uplink/contracts';
import { space } from '@uplink/design-tokens';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { leave } from '@/lib/leave';
import { useLocale } from '@/lib/locale';
import { readFailure } from '@/lib/read-failure';
import { AlwaysDark } from '@/lib/theme';
import { EmptyState, ErrorState, IconButton, LogoGridLoader, OfflineBanner } from '@/ui';
import { TourStage } from '../tour-stage';
import { PANORAMA_BACKGROUND } from '../tour-view';

type WaitingProps = {
  /** Where Close goes when a link opened the tour and nothing is behind it. */
  readonly exit: Href;
  readonly children: ReactNode;
};

/** Before the tour arrives: the dark room, a loader or a message, and always a way out. */
const Waiting = ({ exit, children }: WaitingProps) => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, styles.centered]}>
      {children}
      <View style={[styles.close, { top: insets.top + space[1] }]}>
        <IconButton
          icon="close"
          label={t('actions.close')}
          onPress={() => {
            leave(router, exit);
          }}
          surface="none"
          testID="tour-close"
        />
      </View>
    </View>
  );
};

/** One message for a house that is gone, a house without a tour, and a wrong code. */
const Missing = () => {
  const { t } = useTranslation();
  return <EmptyState title={t('tour.notFoundTitle')} body={t('tour.notFoundBody')} />;
};

const TourContent = ({ code }: { readonly code: string }) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const tour = useTour(code, locale);
  const house: Href = { pathname: '/house/[code]', params: { code } };
  const failure = tour.isError ? readFailure(tour.error) : null;
  // A tour already on the phone goes on without the API, unless the API says that it is gone.
  if (tour.data && failure !== 'missing') {
    return (
      <TourStage key={code} code={code} tour={tour.data} onReload={() => void tour.refetch()} />
    );
  }
  if (failure !== null) {
    return (
      <Waiting exit={house}>
        {failure === 'missing' ? (
          <Missing />
        ) : (
          <View style={styles.failure}>
            <OfflineBanner isForced={failure === 'offline'} />
            <ErrorState onRetry={() => void tour.refetch()} />
          </View>
        )}
      </Waiting>
    );
  }
  return (
    <Waiting exit={house}>
      <View testID="tour-loading">
        <LogoGridLoader delay={0} label={t('tour.loading')} />
      </View>
    </Waiting>
  );
};

/** The 360° tour, full screen and dark in both modes, with light status bar text. */
export const TourScreen = () => {
  const { code } = useLocalSearchParams<{ code: string }>();
  const parsed = listingCodeSchema.safeParse(code);
  return (
    <AlwaysDark>
      {/* On iOS the route sets the status bar (app/_layout.tsx). */}
      {Platform.OS === 'android' && <StatusBar style="light" />}
      {/* A link with a broken code never reaches the API. */}
      {parsed.success ? (
        <TourContent code={parsed.data} />
      ) : (
        <Waiting exit="/">
          <Missing />
        </Waiting>
      )}
    </AlwaysDark>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PANORAMA_BACKGROUND },
  centered: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] },
  failure: { alignSelf: 'stretch' },
  close: { position: 'absolute', start: space[2] },
});
