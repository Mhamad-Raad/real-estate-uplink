import { useTranslation } from 'react-i18next';
import { Screen } from '@/ui';

export const HomeScreen = () => {
  const { t } = useTranslation();
  return <Screen title={t('tabs.home')} />;
};
