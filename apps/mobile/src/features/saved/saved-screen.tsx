import { useTranslation } from 'react-i18next';
import { Screen } from '@/ui';

export const SavedScreen = () => {
  const { t } = useTranslation();
  return <Screen title={t('tabs.saved')} />;
};
