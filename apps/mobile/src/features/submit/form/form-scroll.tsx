import { screenPadding, space } from '@uplink/design-tokens';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/lib/theme';
import { AppText, KeyboardRoom, StatusBarCover } from '@/ui';

type FormScrollProps = {
  readonly title: string;
  readonly scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  /**
   * On Android a tab screen already ends above the tab bar, but a screen pushed over the tabs reaches
   * under the system navigation bar and must keep its last button clear of it.
   */
  readonly isOverTabs?: boolean;
  readonly children: ReactNode;
};

/**
 * A screen with a large title, like `Screen`, that also keeps the focused field above the keyboard
 * and lets taps reach buttons while the keyboard is up.
 */
export const FormScroll = ({ title, scrollRef, isOverTabs = false, children }: FormScrollProps) => {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const isAndroid = Platform.OS === 'android';
  const top = isAndroid ? insets.top : 0;
  const bottom = isAndroid && isOverTabs ? insets.bottom : 0;
  return (
    <KeyboardRoom>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: top + space[6], paddingBottom: bottom + space[10] },
        ]}
      >
        <AppText variant="title1" accessibilityRole="header">
          {title}
        </AppText>
        {children}
      </ScrollView>
      {isOverTabs && <StatusBarCover />}
    </KeyboardRoom>
  );
};

const useStyles = createStyles(({ color }) => ({
  scroll: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: screenPadding, gap: space[6] },
}));
