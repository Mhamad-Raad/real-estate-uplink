import { space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { AppText, Screen } from '@/ui';
import { LanguageList } from '../onboarding';

export const SettingsScreen = () => {
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <Screen title={t('tabs.settings')}>
      <View style={styles.section}>
        <AppText variant="title3" tone="text3" accessibilityRole="header">
          {t('language.label')}
        </AppText>
        <LanguageList selected={locale} />
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({ section: { gap: space[3] } });
