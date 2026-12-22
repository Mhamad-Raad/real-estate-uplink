import { radius, space } from '@uplink/design-tokens';
import type { ComponentRef, RefObject } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Chip, Glass, GLASS_MODES, useGlassSurface, type GlassMode } from '@/ui';
import { Readout } from './readout';
import type { RunResult } from './use-measured-run';

const MODE_NAMES: Record<GlassMode, string> = {
  auto: 'Auto',
  blur: 'Blur',
  tint: 'Tint',
  solid: 'Solid',
};

type SpikePanelProps = {
  readonly mode: GlassMode;
  readonly onModeChange: (mode: GlassMode) => void;
  readonly result: RunResult | undefined;
  readonly isRunning: boolean;
  readonly onRun: () => void;
  readonly blurTarget: RefObject<ComponentRef<typeof View> | null>;
  readonly onLayout: (event: LayoutChangeEvent) => void;
};

/** The floating glass panel, where Home will have its floating controls. */
export const SpikePanel = ({
  mode,
  onModeChange,
  result,
  isRunning,
  onRun,
  blurTarget,
  onLayout,
}: SpikePanelProps) => {
  const insets = useSafeAreaInsets();
  const surface = useGlassSurface('bar', true);
  return (
    <View
      pointerEvents="box-none"
      onLayout={onLayout}
      style={[styles.dock, { paddingBottom: insets.bottom + space[3] }]}
    >
      <Glass level="bar" radius={radius.card} hasText blurTarget={blurTarget} style={styles.panel}>
        <View style={styles.modes}>
          {GLASS_MODES.map((option) => (
            <Chip
              key={option}
              label={MODE_NAMES[option]}
              language="en"
              isActive={option === mode}
              onPress={() => {
                // A change during a run would mix two kinds of glass in one result.
                if (!isRunning) onModeChange(option);
              }}
            />
          ))}
        </View>
        <Readout surface={surface} result={result} isRunning={isRunning} />
        <Button label="Run" language="en" isDisabled={isRunning} onPress={onRun} />
      </Glass>
    </View>
  );
};

const styles = StyleSheet.create({
  dock: { position: 'absolute', start: 0, end: 0, bottom: 0, paddingHorizontal: space[4] },
  panel: { gap: space[3], padding: space[4] },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
