import { screenPadding, space } from '@uplink/design-tokens';
import type { ReactNode } from 'react';
import { Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';

type ScreenProps = { readonly title: string; readonly children?: ReactNode };

/** A scrolling screen with a large title. iOS adds the safe areas itself, Android does not. */
export const Screen = ({ title, children }: ScreenProps) => {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const top = Platform.OS === 'ios' ? 0 : insets.top;
  return (
    <ScrollView
      style={styles.scroll}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { paddingTop: top + space[6] }]}
    >
      <AppText variant="title1" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </ScrollView>
  );
};

const useStyles = createStyles(({ color }) => ({
  scroll: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: screenPadding, paddingBottom: space[10], gap: space[6] },
}));
