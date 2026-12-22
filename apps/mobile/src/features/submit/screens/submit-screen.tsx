import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BuildingScreen } from '@/ui';

const SAMPLE_REFERENCE = 'SUB-0001';

export const SubmitScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <BuildingScreen
      title={t('tabs.submit')}
      links={[
        {
          label: t('submit.send'),
          onPress: () => {
            router.push({
              pathname: '/submission/[reference]',
              params: { reference: SAMPLE_REFERENCE },
            });
          },
        },
      ]}
    />
  );
};
