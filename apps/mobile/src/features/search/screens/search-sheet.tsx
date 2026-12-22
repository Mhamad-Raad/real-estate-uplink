import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BuildingSheet } from '@/ui';

export const SearchSheet = () => {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <BuildingSheet
      title={t('search.title')}
      links={[
        {
          label: t('search.show'),
          onPress: () => {
            router.replace('/results');
          },
        },
      ]}
      onBack={() => {
        router.back();
      }}
    />
  );
};
