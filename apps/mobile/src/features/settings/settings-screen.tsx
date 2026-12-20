import { space } from '@uplink/design-tokens';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { isKitEnabled } from '@/lib/kit-enabled';
import { AppText, Button, Screen } from '@/ui';
import { LanguageList } from '../onboarding';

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
      {isKitEnabled && (
        <Button
          variant="secondary"
          label="Kit"
          onPress={() => {
            router.push('/kit');
          }}
        />
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({ section: { gap: space[3] } });
