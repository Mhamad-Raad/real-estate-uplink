import { minTouchTarget, screenPadding, space } from '@uplink/design-tokens';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { leave } from '@/lib/leave';
import { createStyles } from '@/lib/theme';
import { AppText, TopBar } from '@/ui';

export type LegalSection = { readonly title: string; readonly body: string };

const GAP_UNDER_BAR = space[4];

type LegalPageProps = {
  readonly title: string;
  readonly lead: string;
  readonly sections: readonly LegalSection[];
  /** A last line, such as the app version. */
  readonly footer?: string | undefined;
};

/** A page to read: a title, a short lead, then sections with headings. */
export const LegalPage = ({ title, lead, sections, footer }: LegalPageProps) => {
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  // The top bar floats over the page, so the words start below it.
  const top = insets.top + minTouchTarget + space[3] + GAP_UNDER_BAR;
  return (
    <View style={styles.page}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.content,
          { paddingTop: top, paddingBottom: insets.bottom + space[10] },
        ]}
      >
        <AppText variant="title1" accessibilityRole="header">
          {title}
        </AppText>
        <AppText tone="text2">{lead}</AppText>
        {sections.map((section) => (
          <View key={section.title} style={styles.section}>
            <AppText variant="title3" accessibilityRole="header">
              {section.title}
            </AppText>
            <AppText tone="text2">{section.body}</AppText>
          </View>
        ))}
        {footer !== undefined && (
          <AppText variant="caption" tone="text3">
            {footer}
          </AppText>
        )}
      </Animated.ScrollView>
      <TopBar
        title={title}
        scrollY={scrollY}
        raiseAfter={GAP_UNDER_BAR}
        onBack={() => {
          leave(router, '/');
        }}
      />
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  page: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: screenPadding, gap: space[6] },
  section: { gap: space[2] },
}));
