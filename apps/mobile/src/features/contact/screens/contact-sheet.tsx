import { isolateLtr } from '@uplink/i18n';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, BuildingSheet } from '@/ui';

export const ContactSheet = () => {
  const { t } = useTranslation();
  const router = useRouter();
  // Opened from a house it carries the house code; from Settings it has none.
  const { code } = useLocalSearchParams<'/contact'>();
  return (
    <BuildingSheet
      title={t('contact.title')}
      detail={typeof code === 'string' ? <AppText tone="text3">{isolateLtr(code)}</AppText> : null}
      onBack={() => {
        router.back();
      }}
    />
  );
};
