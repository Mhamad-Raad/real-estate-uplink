import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BuildingScreen } from '@/ui';

export const CityScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const done = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  return (
    <BuildingScreen
      title={t('cityPicker.title')}
      links={[
        { label: t('cities.slemani'), onPress: done },
        { label: t('cities.erbil'), onPress: done },
      ]}
    />
  );
};
