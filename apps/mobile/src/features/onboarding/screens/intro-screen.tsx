import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BuildingScreen } from '@/ui';

export const IntroScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <BuildingScreen
      title={t('intro.title')}
      links={[
        {
          label: t('intro.next'),
          onPress: () => {
            router.replace('/city');
          },
        },
      ]}
    />
  );
};
