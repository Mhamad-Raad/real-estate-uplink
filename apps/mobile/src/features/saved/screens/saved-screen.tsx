import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BuildingScreen } from '@/ui';

export const SavedScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <BuildingScreen
      title={t('tabs.saved')}
      links={[
        {
          label: t('saved.browse'),
          onPress: () => {
            router.navigate('/');
          },
        },
      ]}
    />
  );
};
