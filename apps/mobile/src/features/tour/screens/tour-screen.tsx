import { isolateLtr } from '@uplink/i18n';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, BuildingScreen } from '@/ui';

export const TourScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const { code } = useLocalSearchParams<'/house/[code]/tour'>();
  return (
    <BuildingScreen
      title={t('tour.title')}
      detail={<AppText tone="text3">{isolateLtr(code)}</AppText>}
      onBack={() => {
        router.back();
      }}
    />
  );
};
