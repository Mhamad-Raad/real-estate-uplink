import { radius, space } from '@uplink/design-tokens';
import { StyleSheet } from 'react-native';
import { AppText, Glass } from '@/ui';
import { TEAM_WORDS } from './team-words';
import { useFrameRate } from './use-frame-rate';

/** For our team, to measure on a real phone. Only on the team screen. */
export const FrameRateMeter = () => {
  const { fps, slowFrames } = useFrameRate();
  return (
    <Glass level="pill" radius={radius.chip} hasText style={styles.meter}>
      <AppText variant="caption" tone="text2" language="en" testID="map-frame-rate">
        {TEAM_WORDS.frameRate(fps, slowFrames)}
      </AppText>
    </Glass>
  );
};

const styles = StyleSheet.create({
  meter: { paddingHorizontal: space[3], paddingVertical: space[1] },
});
