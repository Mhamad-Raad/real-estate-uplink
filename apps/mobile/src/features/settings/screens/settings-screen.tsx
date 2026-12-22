import { space } from '@uplink/design-tokens';
import { isolateLtr, type Locale } from '@uplink/i18n';
import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';
import { changeLocale, needsRestartFor, useLocale } from '@/lib/locale';
import { isKitEnabled } from '@/lib/kit-enabled';
import { AppText, Button, Screen } from '@/ui';
import { LanguageList } from '../../onboarding';
import { hasUnsavedSubmission } from '../../submit';
import { AppearancePicker } from '../appearance-picker';
import { appVersion } from '../app-version';
import { SettingsRows, type SettingsRowItem } from '../settings-rows';

const PAGES = [
  { key: 'cities.label', href: '/city', testID: 'settings-city' },
  { key: 'contact.title', href: '/contact', testID: 'settings-contact' },
  { key: 'settings.about', href: '/about', testID: 'settings-about' },
  { key: 'settings.privacy', href: '/privacy', testID: 'settings-privacy' },
  { key: 'settings.terms', href: '/terms', testID: 'settings-terms' },
] as const satisfies readonly {
  readonly key: string;
  readonly href: Href;
  readonly testID: string;
}[];

const Section = ({ title, children }: { readonly title: string; readonly children: ReactNode }) => (
  <View style={styles.section}>
    <AppText variant="title3" tone="text3" accessibilityRole="header">
      {title}
    </AppText>
    {children}
  </View>
);

export const SettingsScreen = () => {
  const { t } = useTranslation();
  const locale = useLocale();
  const router = useRouter();

  // A switch that flips the reading direction restarts the app, which loses a half-filled form.
  const chooseLanguage = (next: Locale) => {
    if (next === locale) return;
    if (!needsRestartFor(next) || !hasUnsavedSubmission()) {
      void changeLocale(next);
      return;
    }
    Alert.alert(t('settings.restartTitle'), t('settings.restartBody'), [
      { text: t('actions.cancel'), style: 'cancel' },
      {
        text: t('settings.restartConfirm'),
        style: 'destructive',
        onPress: () => void changeLocale(next),
      },
    ]);
  };

  const rows: SettingsRowItem[] = PAGES.map(({ key, href, testID }) => ({
    label: t(key),
    testID,
    onPress: () => {
      router.push(href);
    },
  }));
  if (appVersion !== null)
    rows.push({ label: t('settings.version'), value: isolateLtr(appVersion) });

  return (
    <Screen title={t('tabs.settings')}>
      <Section title={t('language.label')}>
        <LanguageList selected={locale} onSelect={chooseLanguage} />
      </Section>
      <Section title={t('appearance.label')}>
        <AppearancePicker />
      </Section>
      {/* Above the pages, so the test flows find it without scrolling. */}
      {isKitEnabled && (
        <Button
          variant="secondary"
          label="Kit"
          language="en"
          onPress={() => {
            router.push('/kit');
          }}
        />
      )}
      <Section title={t('settings.info')}>
        <SettingsRows rows={rows} />
      </Section>
    </Screen>
  );
};

const styles = StyleSheet.create({ section: { gap: space[3] } });
