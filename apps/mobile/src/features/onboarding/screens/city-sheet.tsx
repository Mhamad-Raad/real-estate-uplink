import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Sheet } from '@/ui';
import { CityChoice } from '../city/city-choice';
import { storeCityId } from '../first-launch';

/** Opened from the city next to Home's title. */
export const CitySheet = () => {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Sheet title={t('cityPicker.title')}>
      <CityChoice
        onChosen={({ id }) => {
          storeCityId(id);
          router.back();
        }}
      />
    </Sheet>
  );
};
