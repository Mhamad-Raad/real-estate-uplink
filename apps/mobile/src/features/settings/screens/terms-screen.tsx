import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BuildingScreen } from '@/ui';

export const TermsScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <BuildingScreen
      title={t('settings.terms')}
      onBack={() => {
        router.back();
      }}
    />
  );
};
