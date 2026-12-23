import { screenPadding, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/lib/theme';
import { AppText, Button, LogoGrid, useToast } from '@/ui';
import { storeLink } from '../store-link';

/** Shown instead of the app when this build is older than the API allows. There is no way past it. */
export const UpdateRequiredScreen = () => {
  const styles = useStyles();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const showToast = useToast();
  const link = storeLink();
  const storeFailed = () => {
    showToast({ text: t('updateRequired.storeFailed', { app: t('app.name') }), tone: 'error' });
  };
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space[10], paddingBottom: insets.bottom + space[8] },
      ]}
    >
      <View style={styles.words}>
        <LogoGrid size={72} />
        <AppText variant="title1" accessibilityRole="header" style={styles.centered}>
          {t('updateRequired.title')}
        </AppText>
        <AppText tone="text2" style={styles.centered}>
          {t('updateRequired.body')}
        </AppText>
      </View>
      <Button
        label={t('updateRequired.action')}
        onPress={() => {
          if (link === undefined) {
            storeFailed();
            return;
          }
          Linking.openURL(link).catch(storeFailed);
        }}
      />
    </ScrollView>
  );
};

const useStyles = createStyles(({ color }) => ({
  screen: { flex: 1, backgroundColor: color.bg },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: space[10],
    paddingHorizontal: screenPadding,
  },
  words: { alignItems: 'center', gap: space[4] },
  centered: { textAlign: 'center' },
}));
