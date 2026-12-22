import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BuildingScreen } from '@/ui';

const SAMPLE_CODE = 'UPL-0002';

export const ResultsScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <BuildingScreen
      title={t('search.results')}
      links={[
        {
          label: t('search.title'),
          onPress: () => {
            router.push('/search');
          },
        },
        {
          label: t('listing.title'),
          onPress: () => {
            router.push({ pathname: '/house/[code]', params: { code: SAMPLE_CODE } });
          },
        },
      ]}
      onBack={() => {
        router.back();
      }}
    />
  );
};
