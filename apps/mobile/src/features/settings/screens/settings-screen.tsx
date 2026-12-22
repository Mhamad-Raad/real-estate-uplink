import { space } from '@uplink/design-tokens';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { isKitEnabled } from '@/lib/kit-enabled';
import { AppText, Button, Screen } from '@/ui';
import { LanguageList } from '../../onboarding';
import { AppearancePicker } from '../appearance-picker';

const PAGES = [
  { key: 'cities.label', href: '/city' },
  { key: 'contact.title', href: '/contact' },
  { key: 'settings.about', href: '/about' },
  { key: 'settings.privacy', href: '/privacy' },
  { key: 'settings.terms', href: '/terms' },
] as const satisfies readonly { readonly key: string; readonly href: Href }[];

export const SettingsScreen = () => {
  const { t } = useTranslation();
  const locale = useLocale();
  const router = useRouter();
  return (
    <Screen title={t('tabs.settings')}>
      <View style={styles.section}>
        <AppText variant="title3" tone="text3" accessibilityRole="header">
          {t('language.label')}
        </AppText>
        <LanguageList selected={locale} />
      </View>
      <View style={styles.section}>
        <AppText variant="title3" tone="text3" accessibilityRole="header">
          {t('appearance.label')}
        </AppText>
        <AppearancePicker />
      </View>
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
      <View style={styles.section}>
        {PAGES.map(({ key, href }) => (
          <Button
            key={href}
            variant="secondary"
            label={t(key)}
            onPress={() => {
              router.push(href);
            }}
          />
        ))}
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({ section: { gap: space[3] } });
