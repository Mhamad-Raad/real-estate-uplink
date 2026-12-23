import { UplinkApiProvider } from '@uplink/api-client';
import type { Theme } from '@uplink/design-tokens';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider } from 'react-i18next';
import { Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { isKitEnabled } from '@/lib/kit-enabled';
import { translator, useStoredLocale } from '@/lib/locale';
import { applyStoredAppearance, useTheme } from '@/lib/theme';
import { sampleApi } from '@/mocks';
import { sheetOptions, ToastProvider } from '@/ui';

applyStoredAppearance();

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

const RootLayout = () => {
  const theme = useTheme();
  // On iOS the screens own the status bar, and their default does not follow a switch made in the app.
  const statusBarStyle = theme.scheme === 'dark' ? 'light' : 'dark';
  const hasChosenLanguage = useStoredLocale() !== null;
  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: theme.color.bg }]}>
      <UplinkApiProvider api={sampleApi}>
        <I18nextProvider i18n={translator}>
          <ThemeProvider value={navigationTheme(theme)}>
            {Platform.OS === 'android' && <StatusBar style={statusBarStyle} />}
            <ToastProvider>
              <Stack
                screenOptions={{
                  headerShown: false,
                  animation: 'fade',
                  ...(Platform.OS === 'ios' && { statusBarStyle }),
                }}
              >
                <Stack.Protected guard={hasChosenLanguage}>
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="intro" />
                  <Stack.Screen name="city" />
                  <Stack.Screen
                    name="search"
                    options={{ ...sheetOptions(theme), sheetAllowedDetents: [0.92] }}
                  />
                  <Stack.Screen name="results" />
                  <Stack.Screen name="house/[code]/index" />
                  <Stack.Screen
                    name="house/[code]/tour"
                    options={{
                      presentation: 'fullScreenModal',
                      // The tour is always dark.
                      ...(Platform.OS === 'ios' && { statusBarStyle: 'light' as const }),
                    }}
                  />
                  <Stack.Screen name="contact" options={sheetOptions(theme)} />
                  <Stack.Screen name="submission/[reference]" />
                  <Stack.Screen name="about" />
                  <Stack.Screen name="privacy" />
                  <Stack.Screen name="terms" />
                  <Stack.Screen name="update-required" />
                </Stack.Protected>
                <Stack.Protected guard={hasChosenLanguage && isKitEnabled}>
                  <Stack.Screen name="kit/index" />
                  <Stack.Screen name="kit/glass" />
                  <Stack.Screen name="kit/sheet" options={sheetOptions(theme)} />
                  <Stack.Screen
                    name="kit/tour"
                    options={Platform.OS === 'ios' ? { statusBarStyle: 'light' } : {}}
                  />
                  <Stack.Screen name="kit/map" />
                </Stack.Protected>
                <Stack.Protected guard={!hasChosenLanguage}>
                  <Stack.Screen name="language" />
                </Stack.Protected>
              </Stack>
            </ToastProvider>
          </ThemeProvider>
        </I18nextProvider>
      </UplinkApiProvider>
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({ root: { flex: 1 } });

export default RootLayout;
