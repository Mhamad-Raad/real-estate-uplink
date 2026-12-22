import { formatNumber, isolateLtr } from '@uplink/i18n';
import { Platform, View } from 'react-native';
import { AppText, type GlassSurface } from '@/ui';
import { AUTO_SCROLL } from './auto-scroll';
import type { FrameSummary } from '@/lib/frame-stats';
import type { RunResult } from './use-measured-run';

const SECONDS = AUTO_SCROLL.durationMs / 1000;

/** Team-only words, in English like the rest of the kit. Kept on one line each for a screenshot. */
const describeThread = (
  thread: string,
  { averageFps, slowPercent, worstMs, frames }: FrameSummary,
) =>
  isolateLtr(
    `${thread} ${formatNumber(averageFps)} fps · ${formatNumber(slowPercent)}% slow · worst ${formatNumber(worstMs)} ms · ${formatNumber(frames)} frames`,
  );

type ReadoutProps = {
  readonly surface: GlassSurface;
  readonly result: RunResult | undefined;
  readonly isRunning: boolean;
};

const statusLines = ({ result, isRunning }: Omit<ReadoutProps, 'surface'>) => {
  if (isRunning) return [`Running for ${formatNumber(SECONDS)} s. Do not touch the screen.`];
  if (!result) return [`Run scrolls the list for ${formatNumber(SECONDS)} s from the top.`];
  return [describeThread('UI', result.ui), describeThread('JS', result.js)];
};

export const Readout = ({ surface, result, isRunning }: ReadoutProps) => {
  const lines = [
    isolateLtr(`${Platform.OS} ${String(Platform.Version)} · panel: ${surface}`),
    ...statusLines({ result, isRunning }),
  ];
  return (
    <View testID={result && !isRunning ? 'spike-result' : undefined} accessible>
      {lines.map((line) => (
        <AppText key={line} variant="caption" language="en" tone="text2">
          {line}
        </AppText>
      ))}
    </View>
  );
};
