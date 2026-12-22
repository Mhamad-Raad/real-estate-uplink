import type { FlatList } from 'react-native';
import {
  scrollTo,
  useFrameCallback,
  useSharedValue,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { runPhase, SCROLL_START, stepScroll } from './auto-scroll';
import { addFrame, NO_FRAMES, type FrameStats } from '@/lib/frame-stats';

export type ScrollFramesOptions<Item> = {
  readonly list: AnimatedRef<FlatList<Item>>;
  readonly contentHeight: SharedValue<number>;
  readonly viewportHeight: SharedValue<number>;
  readonly onFinish: (stats: FrameStats) => void;
};

/**
 * Scrolls the list from the UI thread and counts its frames there, so a busy JavaScript thread
 * cannot slow the run itself. Starts inactive; `reset` before each run.
 */
export const useScrollFrames = <Item>({
  list,
  contentHeight,
  viewportHeight,
  onFinish,
}: ScrollFramesOptions<Item>) => {
  const isFinished = useSharedValue(false);
  const startedAt = useSharedValue(-1);
  const lastAt = useSharedValue(-1);
  const scroll = useSharedValue(SCROLL_START);
  const stats = useSharedValue(NO_FRAMES);

  // Times come from the frame stamps, not from the callback's own counters: those start again
  // whenever React registers the callback anew.
  const frameCallback = useFrameCallback(({ timestamp }) => {
    if (isFinished.get()) return;
    if (startedAt.get() < 0) startedAt.set(timestamp);
    const frameMs = lastAt.get() < 0 ? 0 : timestamp - lastAt.get();
    lastAt.set(timestamp);
    const phase = runPhase(timestamp - startedAt.get());
    switch (phase) {
      case 'settle':
        scrollTo(list, 0, 0, false);
        return;
      case 'scroll': {
        const next = stepScroll(scroll.get(), frameMs, contentHeight.get() - viewportHeight.get());
        scroll.set(next);
        scrollTo(list, 0, next.offset, false);
        stats.set(addFrame(stats.get(), frameMs));
        return;
      }
      case 'done':
        isFinished.set(true);
        scheduleOnRN(onFinish, stats.get());
        return;
    }
  }, false);

  const reset = () => {
    isFinished.set(false);
    startedAt.set(-1);
    lastAt.set(-1);
    scroll.set(SCROLL_START);
    stats.set(NO_FRAMES);
  };

  return { frameCallback, reset };
};
