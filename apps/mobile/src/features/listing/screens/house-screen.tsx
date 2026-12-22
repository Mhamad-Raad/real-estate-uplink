import { isolateLtr } from '@uplink/i18n';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, BuildingScreen } from '@/ui';

export const HouseScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code: string }>();
  return (
    <BuildingScreen
      title={t('listing.title')}
      detail={<AppText tone="text3">{isolateLtr(code)}</AppText>}
      links={[
        {
          label: t('listing.walkInside'),
          onPress: () => {
            router.push({ pathname: '/house/[code]/tour', params: { code } });
          },
        },
        {
          label: t('contact.title'),
          onPress: () => {
            router.push({ pathname: '/contact', params: { code } });
          },
        },
      ]}
      onBack={() => {
        router.back();
      }}
    />
  );
};
