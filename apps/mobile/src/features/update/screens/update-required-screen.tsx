import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BuildingScreen } from '@/ui';

export const UpdateRequiredScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <BuildingScreen
      title={t('updateRequired.title')}
      onBack={() => {
        router.back();
      }}
    />
  );
};
