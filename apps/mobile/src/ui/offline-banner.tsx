import { radius, space } from '@uplink/design-tokens';
import { useNetworkState } from 'expo-network';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { isOffline } from '@/lib/is-offline';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';
import { Icon } from './icon';

export const useIsOffline = () => isOffline(useNetworkState());

type OfflineBannerProps = { readonly isForced?: boolean };

export const OfflineBanner = ({ isForced = false }: OfflineBannerProps) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const isPhoneOffline = useIsOffline();
  if (!isPhoneOffline && !isForced) return null;
  return (
    <View accessible accessibilityRole="alert" style={styles.banner}>
      <Icon name="offline" tone="warning" />
      <AppText variant="caption" tone="text2" style={styles.text}>
        {t('states.offline')}
      </AppText>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[4],
    borderRadius: radius.input,
    backgroundColor: color.surface2,
  },
  text: { flex: 1 },
}));
