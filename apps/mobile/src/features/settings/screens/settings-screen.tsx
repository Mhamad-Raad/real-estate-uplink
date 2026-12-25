import { space } from '@uplink/design-tokens';
import { isolateLtr, type Locale } from '@uplink/i18n';
import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { isKitEnabled } from '@/lib/kit-enabled';
import { AppText, Button, Screen } from '@/ui';
import { LanguageList } from '../../onboarding';
import { AppearancePicker } from '../appearance-picker';
import { appVersion } from '../app-version';
import { askBeforeLanguageChange } from '../ask-before-language-change';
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

  const confirmLanguage = (next: Locale) => askBeforeLanguageChange(next, locale, t);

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
        <LanguageList selected={locale} confirm={confirmLanguage} />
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
