import { useTranslation } from 'react-i18next';
import { Screen } from '@/ui';
import { LanguageList } from '../language-list';

export const LanguageScreen = () => {
  const { t } = useTranslation();
  return (
    <Screen title={t('language.title')}>
      <LanguageList selected={null} />
    </Screen>
  );
};
