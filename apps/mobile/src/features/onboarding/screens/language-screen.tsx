import { screenPadding, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/lib/theme';
import { AppText, LogoGrid } from '@/ui';
import { LanguageList } from '../language-list';

/** The first screen of the first launch. Its words are in the phone's language until a choice. */
export const LanguageScreen = () => {
  const styles = useStyles();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space[10], paddingBottom: insets.bottom + space[8] },
      ]}
    >
      <View style={styles.head}>
        <LogoGrid size={56} />
        <AppText variant="title1" accessibilityRole="header" style={styles.centered}>
          {t('language.title')}
        </AppText>
        <AppText tone="text3" style={styles.centered}>
          {t('language.hint')}
        </AppText>
      </View>
      <LanguageList selected={null} />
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
  head: { alignItems: 'center', gap: space[3] },
  centered: { textAlign: 'center' },
}));
