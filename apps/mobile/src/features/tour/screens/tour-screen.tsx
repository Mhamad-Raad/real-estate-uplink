import { isUplinkApiError, useTour } from '@uplink/api-client';
import { space } from '@uplink/design-tokens';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@/lib/locale';
import { AlwaysDark } from '@/lib/theme';
import { EmptyState, ErrorState, IconButton, LogoGridLoader } from '@/ui';
import { TourStage } from '../tour-stage';
import { PANORAMA_BACKGROUND } from '../tour-view';

/** Before the tour arrives: the dark room, a loader or a message, and always a way out. */
const Waiting = ({ children }: { readonly children: ReactNode }) => {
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
            router.back();
          }}
          surface="none"
          testID="tour-close"
        />
      </View>
    </View>
  );
};

const TourContent = ({ code }: { readonly code: string }) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const tour = useTour(code, locale);
  if (tour.data) return <TourStage key={code} code={code} tour={tour.data} />;
  if (tour.isError) {
    return (
      <Waiting>
        {isUplinkApiError(tour.error) && tour.error.code === 'NOT_FOUND' ? (
          <EmptyState title={t('tour.noTour')} body={null} />
        ) : (
          <ErrorState onRetry={() => void tour.refetch()} />
        )}
      </Waiting>
    );
  }
  return (
    <Waiting>
      <View accessible accessibilityLabel={t('tour.loading')} testID="tour-loading">
        <LogoGridLoader delay={0} />
      </View>
    </Waiting>
  );
};

/** The 360° tour, full screen and dark in both modes, with light status bar text. */
export const TourScreen = () => {
  const { code } = useLocalSearchParams<{ code: string }>();
  return (
    <AlwaysDark>
      {/* On iOS the route sets the status bar (app/_layout.tsx). */}
      {Platform.OS === 'android' && <StatusBar style="light" />}
      <TourContent code={code} />
    </AlwaysDark>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PANORAMA_BACKGROUND },
  centered: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] },
  close: { position: 'absolute', start: space[2] },
});
