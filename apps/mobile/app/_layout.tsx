import { color } from '@uplink/design-tokens';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { isKitEnabled } from '@/lib/kit-enabled';
import { translator, useStoredLocale } from '@/lib/locale';
import { sheetOptions, ToastProvider } from '@/ui';

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: color.accent,
    background: color.bg,
    card: color.bgRaised,
    text: color.text,
    border: color.line,
  },
};

const RootLayout = () => {
  const hasChosenLanguage = useStoredLocale() !== null;
  return (
    <GestureHandlerRootView style={styles.root}>
      <I18nextProvider i18n={translator}>
        <ThemeProvider value={theme}>
          <StatusBar style="light" />
          <ToastProvider>
            <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
              <Stack.Protected guard={hasChosenLanguage}>
                <Stack.Screen name="(tabs)" />
              </Stack.Protected>
              <Stack.Protected guard={hasChosenLanguage && isKitEnabled}>
                <Stack.Screen name="kit/index" />
                <Stack.Screen name="kit/sheet" options={sheetOptions} />
              </Stack.Protected>
              <Stack.Protected guard={!hasChosenLanguage}>
                <Stack.Screen name="language" />
              </Stack.Protected>
            </Stack>
          </ToastProvider>
        </ThemeProvider>
      </I18nextProvider>
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: color.bg } });

export default RootLayout;
