import { useTranslation } from 'react-i18next';
import { Screen } from '@/ui';

export const SubmitScreen = () => {
  const { t } = useTranslation();
  return <Screen title={t('tabs.submit')} />;
};
