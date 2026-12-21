import { BlurTargetView } from 'expo-blur';
import { useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { View, type FlatList } from 'react-native';
import { useAnimatedRef, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { createStyles } from '@/lib/theme';
import { GlassModeProvider, TopBar, type GlassMode } from '@/ui';
import { PhotoList, type PhotoRow } from './photo-list';
import { SpikePanel } from './spike-panel';
import { useMeasuredRun, type RunResult } from './use-measured-run';

const TITLE = 'Glass spike';

/**
 * Spike A: a long photo list under the glass top bar and a floating glass panel, as Home will
 * have them, with a repeatable scroll and a frame count. For our team only.
 */
export const GlassSpikeScreen = () => {
  const styles = useStyles();
  const router = useRouter();
  const [mode, setMode] = useState<GlassMode>('auto');
  const [results, setResults] = useState<Partial<Record<GlassMode, RunResult>>>({});
  const [panelHeight, setPanelHeight] = useState(0);
  const blurTarget = useRef<ComponentRef<typeof View>>(null);
  const list = useAnimatedRef<FlatList<PhotoRow>>();
  const scrollY = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const viewportHeight = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(({ contentOffset }) => {
    scrollY.set(contentOffset.y);
  });
  const run = useMeasuredRun({ list, contentHeight, viewportHeight });

  return (
    <GlassModeProvider mode={mode}>
      <View style={styles.screen}>
        <BlurTargetView ref={blurTarget} style={styles.screen}>
          <PhotoList
            listRef={list}
            title={TITLE}
            onScroll={onScroll}
            bottomSpace={panelHeight}
            onContentHeight={(height) => {
              contentHeight.set(height);
            }}
            onViewportHeight={(height) => {
              viewportHeight.set(height);
            }}
          />
        </BlurTargetView>
        <TopBar
          title={TITLE}
          scrollY={scrollY}
          onBack={() => {
            router.back();
          }}
        />
        <SpikePanel
          mode={mode}
          onModeChange={setMode}
          result={results[mode]}
          isRunning={run.isRunning}
          blurTarget={blurTarget}
          onLayout={({ nativeEvent }) => {
            setPanelHeight(nativeEvent.layout.height);
          }}
          onRun={() => {
            run.start((result) => {
              setResults((previous) => ({ ...previous, [mode]: result }));
            });
          }}
        />
      </View>
    </GlassModeProvider>
  );
};

const useStyles = createStyles(({ color }) => ({
  screen: { flex: 1, backgroundColor: color.bg },
}));
