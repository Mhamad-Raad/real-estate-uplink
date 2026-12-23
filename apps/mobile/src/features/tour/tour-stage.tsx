import type { Tour } from '@uplink/contracts';
import { minTouchTarget, space } from '@uplink/design-tokens';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '@/lib/reduce-motion';
import { ErrorState, LogoGridLoader, OfflineBanner } from '@/ui';
import { TourBottomBar, TourTopBar } from './tour-bars';
import { GyroscopeHint, HotspotCard, TourInfo } from './tour-cards';
import { TourFallback } from './tour-fallback';
import { RoomList, TourPanel } from './tour-panels';
import { hotspotTitle, roomOf } from './tour-state';
import { PANORAMA_BACKGROUND, TourView, type TourViewHandle } from './tour-view';
import { useTourStage } from './use-tour-stage';

type StageProps = { readonly code: string; readonly tour: Tour };

/** Above the bottom bar: the info point card, the hint, or the offline note. */
const BottomStack = ({ stage, tour }: { stage: ReturnType<typeof useTourStage>; tour: Tour }) => {
  const insets = useSafeAreaInsets();
  const title = hotspotTitle(tour, stage.state.sceneId, stage.state.hotspotId);
  return (
    <View
      pointerEvents="box-none"
      style={[styles.stack, { bottom: insets.bottom + minTouchTarget + space[8] }]}
    >
      <OfflineBanner />
      {title !== undefined && <HotspotCard title={title} onClose={stage.closeHotspot} />}
      {stage.isHintShown && <GyroscopeHint onHide={stage.hideHint} />}
    </View>
  );
};

/** The tour on screen with its glass controls, or what to do when it cannot be shown. */
export const TourStage = ({ code, tour }: StageProps) => {
  const { t } = useTranslation();
  const router = useRouter();
  const reduceMotion = useReduceMotion();
  const viewer = useRef<TourViewHandle>(null);
  const stage = useTourStage(viewer);
  const { phase, sceneId, panel, gyroscope, attempt } = stage.state;
  const isShowing = phase === 'showing';
  const room = sceneId === null ? undefined : roomOf(tour, sceneId);
  const close = () => {
    router.back();
  };

  return (
    <View style={styles.screen}>
      {phase !== 'unsupported' && (
        <TourView
          key={attempt}
          ref={viewer}
          tour={tour}
          options={{ reduceMotion }}
          {...stage.viewerEvents}
        />
      )}
      {phase === 'opening' && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centered]}>
          <LogoGridLoader />
        </View>
      )}
      {phase === 'failed' && (
        <View style={[StyleSheet.absoluteFill, styles.cover, styles.centered]}>
          <ErrorState onRetry={stage.retry} />
        </View>
      )}
      {phase === 'unsupported' && (
        <View style={[StyleSheet.absoluteFill, styles.cover]}>
          <TourFallback code={code} />
        </View>
      )}
      <TourTopBar
        // While a room opens its name is a placeholder; without a room, the bar names the tour.
        roomName={room?.name ?? (phase === 'opening' ? null : t('tour.title'))}
        sceneId={sceneId}
        onClose={close}
        onInfo={() => {
          stage.openPanel('info');
        }}
      />
      {phase !== 'unsupported' && phase !== 'failed' && (
        <>
          <BottomStack stage={stage} tour={tour} />
          <TourBottomBar
            isReady={isShowing}
            gyroscope={gyroscope}
            onRooms={() => {
              stage.openPanel('rooms');
            }}
            onGyroscope={stage.toggleGyroscope}
          />
        </>
      )}
      <TourPanel
        title={t('tour.roomsTitle')}
        isOpen={panel === 'rooms'}
        onClose={stage.closePanel}
        testID="tour-room-list"
      >
        <RoomList tour={tour} sceneId={sceneId} onPick={stage.goToRoom} />
      </TourPanel>
      <TourPanel
        title={t('tour.info')}
        isOpen={panel === 'info'}
        onClose={stage.closePanel}
        testID="tour-info-panel"
      >
        <TourInfo
          code={code}
          onAsk={() => {
            stage.closePanel();
            router.push({ pathname: '/contact', params: { code } });
          }}
        />
      </TourPanel>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PANORAMA_BACKGROUND },
  centered: { alignItems: 'center', justifyContent: 'center' },
  cover: { backgroundColor: PANORAMA_BACKGROUND },
  stack: { position: 'absolute', start: space[4], end: space[4], gap: space[3] },
});
