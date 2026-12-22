import { radius, space } from '@uplink/design-tokens';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@/lib/locale';
import { useReduceMotion } from '@/lib/reduce-motion';
import { AlwaysDark } from '@/lib/theme';
import { AppText, Button, EmptyState, ErrorState, Glass, IconButton, LogoGridLoader } from '@/ui';
import { PANORAMA_BACKGROUND, TourView, type TourProblem, type TourViewHandle } from '../tour';
import { nextRoom, sampleTour } from './sample-tour';
import { RUN_LENGTH, useRoomChangeRun, type RunState } from './use-room-change-run';

// Measuring controls are for our team only, so their words stay in English like the kit's.
const RUN_LABEL = `Run ${RUN_LENGTH} room changes`;

type Problem = { readonly code: TourProblem; readonly detail: string };

const runSummary = ({ changeTimes, hasFailed }: RunState) => {
  if (changeTimes.length === 0 && !hasFailed) return '';
  const times = `${String(changeTimes.length)}/${String(RUN_LENGTH)} · ${changeTimes.join(' ')} ms`;
  return hasFailed ? `${times} · stopped` : times;
};

type RunPanelProps = {
  readonly run: RunState;
  readonly canStart: boolean;
  readonly onStart: () => void;
  readonly restarts: readonly string[];
  readonly problem: Problem | null;
  readonly bottom: number;
};

/** The measuring controls and what the viewer reported. */
const RunPanel = ({ run, canStart, onStart, restarts, problem, bottom }: RunPanelProps) => (
  <Glass
    level="bar"
    hasText
    radius={radius.card}
    style={[styles.panel, { marginBottom: bottom + space[4] }]}
  >
    <Button variant="secondary" label={RUN_LABEL} isDisabled={!canStart} onPress={onStart} />
    <AppText variant="monoLabel" language="en" testID="tour-run-status">
      {runSummary(run)}
    </AppText>
    {restarts.length > 0 && (
      <AppText variant="monoLabel" language="en" testID="tour-restarts">
        {`restarted (low memory): ${restarts.join(', ')}`}
      </AppText>
    )}
    {problem && (
      <AppText variant="monoLabel" language="en" tone="danger" numberOfLines={2}>
        {`${problem.code}: ${problem.detail}`}
      </AppText>
    )}
  </Glass>
);

/** The tour spike: ten test rooms in the WebView viewer, with an automatic run for measuring. */
const TourSpike = ({ onRetry }: { readonly onRetry: () => void }) => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const reduceMotion = useReduceMotion();
  const tour = useMemo(() => sampleTour(locale), [locale]);
  const viewer = useRef<TourViewHandle>(null);
  const [sceneId, setSceneId] = useState<string | null>(null);
  // Read by the run between renders, so it must not wait for the state above.
  const currentScene = useRef<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [restarts, setRestarts] = useState<readonly string[]>([]);
  const run = useRoomChangeRun(() => {
    const next = nextRoom(tour, currentScene.current ?? tour.startSceneId);
    viewer.current?.goToScene(next);
    return next;
  });
  const roomName = tour.scenes.find(({ id }) => id === sceneId)?.name ?? '';

  // Trying again cannot help these: the phone or the build cannot show the tour.
  if (problem?.code === 'noWebgl' || problem?.code === 'unsafePage') {
    return (
      <View style={[styles.screen, styles.centered]}>
        <EmptyState
          title={t(problem.code === 'noWebgl' ? 'tour.unsupported' : 'states.errorTitle')}
          body={null}
          action={{ label: t('actions.close'), onPress: router.back }}
        />
      </View>
    );
  }
  if (problem?.code === 'stopped') {
    return (
      <View style={[styles.screen, styles.centered]}>
        <ErrorState onRetry={onRetry} />
      </View>
    );
  }
  return (
    <View style={styles.screen}>
      <TourView
        ref={viewer}
        tour={tour}
        options={{ reduceMotion }}
        onSceneChanged={(id) => {
          currentScene.current = id;
          setSceneId(id);
          // A room arrived, so an earlier problem is over.
          setProblem(null);
          run.onSceneChanged(id);
        }}
        onError={(code, detail) => {
          setProblem({ code, detail });
          run.onChangeFailed();
        }}
        onRestarted={(reason) => {
          // The new page opens the same room; the loader shows until it is there.
          setSceneId(null);
          setRestarts((list) => [...list, reason]);
          run.onChangeFailed();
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
      <RunPanel
        run={run.state}
        canStart={!run.state.isRunning && sceneId !== null}
        onStart={run.start}
        restarts={restarts}
        problem={problem}
        bottom={insets.bottom}
      />
    </View>
  );
};

/** The tour is dark in both modes, with light status bar text (set by the route on iOS). */
export const TourSpikeScreen = () => {
  // Trying again after the page stopped starts the whole tour afresh.
  const [attempt, setAttempt] = useState(0);
  return (
    <AlwaysDark>
      {Platform.OS === 'android' && <StatusBar style="light" />}
      <TourSpike
        key={attempt}
        onRetry={() => {
          setAttempt((count) => count + 1);
        }}
      />
    </AlwaysDark>
  );
};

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
