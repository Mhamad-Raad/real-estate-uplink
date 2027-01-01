import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';

/** The page colour behind the clock, so text that scrolls up never mixes with it. */
export const StatusBarCover = () => {
  const { color } = useTheme();
  const { top } = useSafeAreaInsets();
  return (
    <View
      pointerEvents="none"
      style={[styles.cover, { height: top, backgroundColor: color.bg }]}
      testID="status-bar-cover"
    />
  );
};

const styles = StyleSheet.create({
  cover: { position: 'absolute', top: 0, start: 0, end: 0 },
});
