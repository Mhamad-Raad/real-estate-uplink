import { screenPadding, space } from '@uplink/design-tokens';
import { LOCALES, LOCALE_NAMES } from '@uplink/i18n';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { changeLocale, useLocale } from '@/lib/locale';
import { AppText, Button, Chip, TopBar } from '@/ui';
import { createStyles } from '@/lib/theme';
import { AppearancePicker } from '../settings';
import { ContentSections } from './content-sections';
import { ControlSections } from './control-sections';
import { Section } from './section';

const TITLE = 'Kit';

/** Every component in one place, to check in each language. Not in store builds. */
export const KitScreen = () => {
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(({ contentOffset }) => {
    scrollY.set(contentOffset.y);
  });
  return (
    <View style={styles.screen}>
      <Animated.ScrollView
        onScroll={onScroll}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space[18], paddingBottom: insets.bottom + space[10] },
        ]}
      >
        <AppText variant="display" language="en" accessibilityRole="header">
          {TITLE}
        </AppText>
        <View style={styles.languages}>
          {LOCALES.map((option) => (
            <Chip
              key={option}
              label={LOCALE_NAMES[option]}
              language={option}
              isActive={option === locale}
              onPress={() => void changeLocale(option)}
            />
          ))}
        </View>
        <AppearancePicker />
        <ControlSections />
        <Section name="Sheet, TopBar">
          <Button
            variant="secondary"
            label="Sheet"
            onPress={() => {
              router.push('/kit/sheet');
            }}
          />
        </Section>
        <Section name="Spike A: glass">
          <Button
            variant="secondary"
            label="Glass spike"
            onPress={() => {
              router.push('/kit/glass');
            }}
          />
        </Section>
        <Section name="Spike B: tour">
          <Button
            variant="secondary"
            label="Tour"
            onPress={() => {
              router.push('/kit/tour');
            }}
          />
        </Section>
        <Section name="Spike C: map">
          <Button
            variant="secondary"
            label="Map spike"
            onPress={() => {
              router.push('/kit/map');
            }}
          />
        </Section>
        <Section name="Screens: intro, update required">
          <Button
            variant="secondary"
            label="Intro"
            onPress={() => {
              router.push('/intro');
            }}
          />
          <Button
            variant="secondary"
            label="Update required"
            onPress={() => {
              router.push('/update-required');
            }}
          />
        </Section>
        <ContentSections />
      </Animated.ScrollView>
      <TopBar
        title={TITLE}
        scrollY={scrollY}
        onBack={() => {
          router.back();
        }}
      />
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  screen: { flex: 1, backgroundColor: color.bg },
  content: { gap: space[10], paddingHorizontal: screenPadding },
  languages: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
}));
