import { radius, space } from '@uplink/design-tokens';
import type { TourErrorCode } from '@uplink/contracts';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@/lib/locale';
import { AlwaysDark } from '@/lib/theme';
import { AppText, Button, EmptyState, Glass, IconButton, LogoGridLoader } from '@/ui';
import { PANORAMA_BACKGROUND, TourView, type TourViewHandle } from '../tour';
import { nextRoom, sampleTour } from './sample-tour';
import { RUN_LENGTH, useRoomChangeRun } from './use-room-change-run';

// Measuring controls are for our team only, so their words stay in English like the kit's.
const RUN_LABEL = `Run ${RUN_LENGTH} room changes`;

const runSummary = (times: readonly number[]) =>
  times.length === 0 ? '' : `${times.length}/${RUN_LENGTH} · ${times.join(' ')} ms`;

/** The tour spike: ten test rooms in the WebView viewer, with an automatic run for measuring. */
const TourSpike = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const reduceMotion = useReducedMotion();
  const tour = useMemo(() => sampleTour(locale), [locale]);
  const viewer = useRef<TourViewHandle>(null);
  const [sceneId, setSceneId] = useState<string | null>(null);
  // Read by the run between renders, so it must not wait for the state above.
  const currentScene = useRef<string | null>(null);
  const [problem, setProblem] = useState<{ code: TourErrorCode; detail: string } | null>(null);
  const run = useRoomChangeRun(() => {
    viewer.current?.goToScene(nextRoom(tour, currentScene.current ?? tour.startSceneId));
  });
  const roomName = tour.scenes.find(({ id }) => id === sceneId)?.name ?? '';

  if (problem?.code === 'noWebgl') {
    return (
      <View style={[styles.screen, styles.centered]}>
        <EmptyState
          title={t('tour.unsupported')}
          body=""
          action={{ label: t('actions.close'), onPress: router.back }}
        />
      </View>
    );
  }
  return (
    <View style={styles.screen}>
      <TourView
        // A new language is a new tour: start the page again with the new names.
        key={locale}
        ref={viewer}
        tour={tour}
        options={{ reduceMotion }}
        onSceneChanged={(id) => {
          currentScene.current = id;
          setSceneId(id);
          run.onSceneChanged();
        }}
        onError={(code, detail) => {
          setProblem({ code, detail });
        }}
      />
      {sceneId === null && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centered]}>
          <LogoGridLoader />
        </View>
      )}
      <Glass level="bar" hasText style={[styles.bar, { paddingTop: insets.top }]}>
        <View style={styles.row}>
          <IconButton
            icon="close"
            label={t('actions.close')}
            onPress={router.back}
            surface="none"
            testID="tour-close"
          />
          <AppText variant="title3" numberOfLines={1} style={styles.title} testID="tour-room-name">
            {roomName}
          </AppText>
        </View>
      </Glass>
      <Glass
        level="bar"
        hasText
        radius={radius.card}
        style={[styles.panel, { marginBottom: insets.bottom + space[4] }]}
      >
        <Button
          variant="secondary"
          label={RUN_LABEL}
          isDisabled={run.state.isRunning || sceneId === null}
          onPress={run.start}
        />
        <AppText variant="monoLabel" language="en" testID="tour-run-status">
          {runSummary(run.state.changeTimes)}
        </AppText>
        {problem && (
          <AppText variant="monoLabel" language="en" tone="danger" numberOfLines={2}>
            {`${problem.code}: ${problem.detail}`}
          </AppText>
        )}
      </Glass>
    </View>
  );
};

/** The tour is dark in both modes, with light status bar text. */
export const TourSpikeScreen = () => (
  <AlwaysDark>
    <StatusBar style="light" />
    <TourSpike />
  </AlwaysDark>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PANORAMA_BACKGROUND },
  centered: { alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', top: 0, start: 0, end: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  title: { flex: 1 },
  panel: {
    position: 'absolute',
    bottom: 0,
    start: space[4],
    end: space[4],
    gap: space[2],
    padding: space[4],
  },
});
