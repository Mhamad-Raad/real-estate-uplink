import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BuildingScreen } from '@/ui';

const SAMPLE_CODE = 'UPL-0001';

export const HomeScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <BuildingScreen
      title={t('tabs.home')}
      links={[
        {
          label: t('home.search'),
          onPress: () => {
            router.push('/search');
          },
        },
        {
          label: t('cityPicker.title'),
          onPress: () => {
            router.push('/city');
          },
        },
        {
          label: t('listing.title'),
          onPress: () => {
            router.push({ pathname: '/house/[code]', params: { code: SAMPLE_CODE } });
          },
        },
      ]}
    />
  );
};
