import { screenPadding, space } from '@uplink/design-tokens';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/lib/theme';
import { AppText } from '@/ui';

type FormScrollProps = {
  readonly title: string;
  readonly scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  readonly children: ReactNode;
};

/**
 * A screen with a large title, like `Screen`, that also keeps the focused field above the keyboard
 * and lets taps reach buttons while the keyboard is up.
 */
export const FormScroll = ({ title, scrollRef, children }: FormScrollProps) => {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const top = Platform.OS === 'ios' ? 0 : insets.top;
  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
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
