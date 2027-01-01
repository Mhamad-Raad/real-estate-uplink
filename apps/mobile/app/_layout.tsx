import { UplinkApiProvider } from '@uplink/api-client';
import type { Theme } from '@uplink/design-tokens';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Splash, useFirstLaunchStep } from '@/features/onboarding';
import { PhotoFlight } from '@/features/photo-flight';
import { useMustUpdate } from '@/features/update';
import { createAppQueryClient, keepAppConfig } from '@/lib/app-config-copy';
import { provideBundledMedia } from '@/lib/bundled-media';
import { isKitEnabled } from '@/lib/kit-enabled';
import { translator } from '@/lib/locale';
import { refreshWithThePhone } from '@/lib/refresh-with-the-phone';
import { applyStoredAppearance, useTheme } from '@/lib/theme';
import { appApi, sampleMedia } from '@/mocks';
import { sheetOptions, ToastProvider } from '@/ui';

refreshWithThePhone();
applyStoredAppearance();
// The only place that knows the sample data: all of it, or, with `EXPO_PUBLIC_API_URL`, only what the
// API does not serve yet. Iteration 5 leaves the real API alone here and drops the pictures.
const api = keepAppConfig(appApi);
provideBundledMedia(sampleMedia);

/** A link that starts the app opens over Home, so a sheet is a sheet and there is always a way back. */
export const unstable_settings = { anchor: '(tabs)' };

const navigationTheme = ({ scheme, color }: Theme) => {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: color.accent,
      background: color.bg,
      card: color.bgRaised,
      text: color.text,
      border: color.line,
    },
  };
};

type StatusBarStyle = 'light' | 'dark';
type AppStackProps = { readonly theme: Theme; readonly statusBarStyle: StatusBarStyle };

/** First launch: language, intro, city, then the app. A build that is too old sees only the update. */
const AppStack = ({ theme, statusBarStyle }: AppStackProps) => {
  const step = useFirstLaunchStep();
  const isBlocked = useMustUpdate();
  const isOpen = step === 'app' && !isBlocked;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        // On iOS the screens own the status bar, and their default does not follow a switch made in the app.
        ...(Platform.OS === 'ios' && { statusBarStyle }),
      }}
    >
      <Stack.Protected guard={isOpen}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="search"
          options={{ ...sheetOptions(theme), sheetAllowedDetents: [0.92] }}
        />
        <Stack.Screen name="results" />
        <Stack.Screen name="house/[code]/index" />
        <Stack.Screen
          name="house/[code]/tour"
          options={{
            // Not a modal: on iOS, VoiceOver cannot reach the contact sheet over a modal.
            // The back swipe is off, since a swipe looks around the room.
            gestureEnabled: false,
            // The tour is always dark.
            ...(Platform.OS === 'ios' && { statusBarStyle: 'light' as const }),
          }}
        />
        <Stack.Screen name="contact" options={sheetOptions(theme)} />
        <Stack.Screen
          name="city-sheet"
          options={{ ...sheetOptions(theme), sheetAllowedDetents: 'fitToContents' }}
        />
        <Stack.Screen name="submission/[reference]" />
        <Stack.Screen name="about" />
        <Stack.Screen name="privacy" />
        <Stack.Screen name="terms" />
        {/* Named here, or a wrong address would get past the first launch and the update screen. */}
        <Stack.Screen name="+not-found" />
      </Stack.Protected>
      <Stack.Protected guard={isOpen && isKitEnabled}>
        <Stack.Screen name="kit/index" />
        <Stack.Screen name="kit/glass" />
        <Stack.Screen name="kit/sheet" options={sheetOptions(theme)} />
        <Stack.Screen
          name="kit/tour"
          options={Platform.OS === 'ios' ? { statusBarStyle: 'light' } : {}}
        />
        <Stack.Screen name="kit/map" />
      </Stack.Protected>
      <Stack.Protected guard={!isBlocked && step === 'language'}>
        <Stack.Screen name="language" />
      </Stack.Protected>
      <Stack.Protected guard={!isBlocked && step === 'intro'}>
        <Stack.Screen name="intro" />
      </Stack.Protected>
      {/* Also open later, from Settings, to change the city. */}
      <Stack.Protected guard={!isBlocked && (step === 'city' || step === 'app')}>
        <Stack.Screen name="city" />
      </Stack.Protected>
      <Stack.Protected guard={isBlocked}>
        <Stack.Screen name="update-required" />
      </Stack.Protected>
    </Stack>
  );
};

const RootLayout = () => {
  const theme = useTheme();
  const [queryClient] = useState(createAppQueryClient);
  const [isSplashOver, setIsSplashOver] = useState(false);
  const endSplash = useCallback(() => {
    setIsSplashOver(true);
  }, []);
  // The splash is dark in both modes.
  const statusBarStyle = theme.scheme === 'dark' || !isSplashOver ? 'light' : 'dark';
  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: theme.color.bg }]}>
      <UplinkApiProvider api={api} queryClient={queryClient}>
        <I18nextProvider i18n={translator}>
          <ThemeProvider value={navigationTheme(theme)}>
            {Platform.OS === 'android' && <StatusBar style={statusBarStyle} />}
            <ToastProvider>
              <AppStack theme={theme} statusBarStyle={statusBarStyle} />
            </ToastProvider>
            <PhotoFlight />
            <Splash onDone={endSplash} />
          </ThemeProvider>
        </I18nextProvider>
      </UplinkApiProvider>
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({ root: { flex: 1 } });

export default RootLayout;
