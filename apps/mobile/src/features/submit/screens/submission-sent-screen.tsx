import { isolateLtr } from '@uplink/i18n';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, BuildingScreen } from '@/ui';

export const SubmissionSentScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const { reference } = useLocalSearchParams<'/submission/[reference]'>();
  return (
    <BuildingScreen
      title={t('submit.sentTitle')}
      detail={<AppText tone="text3">{isolateLtr(reference)}</AppText>}
      links={[
        {
          label: t('tabs.home'),
          onPress: () => {
            router.dismissTo('/');
          },
        },
      ]}
    />
  );
};
