import { screenPadding } from '@uplink/design-tokens';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/lib/theme';
import { EmptyState } from '@/ui';

/** For a link to a page we do not have. The words are the ones the dashboard uses for the same. */
export const NotFoundScreen = () => {
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <EmptyState
        title={t('dashboard.notFound.title')}
        body={t('dashboard.notFound.body')}
        action={{
          label: t('tabs.home'),
          onPress: () => {
            router.dismissTo('/');
          },
        }}
      />
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  screen: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: screenPadding,
    backgroundColor: color.bg,
  },
}));
