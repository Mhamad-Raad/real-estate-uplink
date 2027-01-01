import { duration, screenPadding, space } from '@uplink/design-tokens';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  BackHandler,
  I18nManager,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { createStyles } from '@/lib/theme';
import { AppText, Button, LogoGrid } from '@/ui';
import { markIntroSeen } from '../first-launch';
import { INTRO_PAGES } from '../intro/intro-pages';
import { PageDots } from '../intro/page-dots';

/** A swipe this long toward the next page turns it; the other way goes back. */
const SWIPE = 48;
const FORWARD = I18nManager.isRTL ? 1 : -1;
const LAST = INTRO_PAGES.length - 1;

/** On a short phone the picture gives way, so the words under it fit without scrolling. */
const SHORT_PHONE = 700;
const pictureHeightFor = ({ width, height }: { readonly width: number; readonly height: number }) =>
  Math.min(height * (height < SHORT_PHONE ? 0.43 : 0.46), width * 1.1);

/** Three short pages after the language, shown once. Skip or finishing moves on to the city. */
export const IntroScreen = () => {
  const styles = useStyles();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const phone = useWindowDimensions();
  const [page, setPage] = useState(0);
  const current = INTRO_PAGES[page] ?? INTRO_PAGES[0];
  const title = t(`intro.${current.key}.title`);
  const body = t(`intro.${current.key}.body`);
  const spokenBody = 'spoken' in current ? `${body} ${t(current.spoken)}` : body;

  const turn = (step: 1 | -1) => {
    setPage((shown) => Math.min(LAST, Math.max(0, shown + step)));
  };
  // A new page starts at its top and is announced, as it would be by sliding in on screen.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const shownPage = useRef(page);
  useEffect(() => {
    if (shownPage.current === page) return;
    shownPage.current = page;
    scroll.current?.scrollTo({ y: 0, animated: false });
    AccessibilityInfo.announceForAccessibility(title);
  }, [page, title]);
  // Android's back button turns back a page before it leaves the intro.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (page === 0) return false;
      turn(-1);
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [page]);
  const swipe = usePanGesture({
    // Up and down belong to the page, which scrolls when the text is large.
    activeOffsetX: [-16, 16],
    failOffsetY: [-12, 12],
    onDeactivate: ({ translationX }) => {
      'worklet';
      if (Math.abs(translationX) < SWIPE) return;
      scheduleOnRN(turn, Math.sign(translationX) === FORWARD ? 1 : -1);
    },
  });

  const { Picture } = current;
  return (
    <View style={[styles.screen, { paddingTop: insets.top + space[3] }]}>
      <View style={styles.topBar}>
        <LogoGrid size={28} />
        <Pressable
          testID="intro-skip"
          accessibilityRole="button"
          hitSlop={space[2]}
          onPress={markIntroSeen}
          style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
        >
          <AppText tone="text2">{t('intro.skip')}</AppText>
        </Pressable>
      </View>
      <GestureDetector gesture={swipe}>
        <ScrollView ref={scroll} style={styles.flex} contentContainerStyle={styles.content}>
          <Animated.View
            key={current.key}
            testID={`intro-page-${current.key}`}
            entering={FadeIn.duration(duration.base)}
            style={styles.page}
          >
            <View
              style={{ height: pictureHeightFor(phone) }}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Picture />
            </View>
            <View style={styles.words}>
              <AppText variant="title1" accessibilityRole="header">
                {title}
              </AppText>
              <AppText tone="text2" accessibilityLabel={spokenBody}>
                {body}
              </AppText>
            </View>
          </Animated.View>
        </ScrollView>
      </GestureDetector>
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + space[4] }]}>
        <Button
          label={page === LAST ? t('intro.start') : t('intro.next')}
          onPress={() => {
            if (page === LAST) markIntroSeen();
            else turn(1);
          }}
        />
        <PageDots count={INTRO_PAGES.length} current={page} />
      </View>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  screen: { flex: 1, backgroundColor: color.bg },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: screenPadding,
  },
  skip: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  content: { flexGrow: 1, paddingHorizontal: screenPadding, paddingVertical: space[5] },
  page: { gap: space[8] },
  words: { gap: space[3] },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[4],
    paddingHorizontal: screenPadding,
    paddingTop: space[3],
  },
}));
