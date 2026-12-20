import { color } from '@uplink/design-tokens';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider } from 'react-i18next';
import { translator, useStoredLocale } from '@/lib/locale';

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
    <I18nextProvider i18n={translator}>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
          <Stack.Protected guard={hasChosenLanguage}>
            <Stack.Screen name="(tabs)" />
          </Stack.Protected>
          <Stack.Protected guard={!hasChosenLanguage}>
            <Stack.Screen name="language" />
          </Stack.Protected>
        </Stack>
      </ThemeProvider>
    </I18nextProvider>
  );
};

export default RootLayout;
