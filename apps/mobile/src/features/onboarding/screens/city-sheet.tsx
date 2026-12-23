import { useTranslation } from 'react-i18next';
import { Sheet } from '@/ui';
import { CityChoice } from '../city/city-choice';
import { useLeave } from '../city/use-leave';
import { storeCityId } from '../first-launch';

/** Opened from the city next to Home's title. */
export const CitySheet = () => {
  const { t } = useTranslation();
  const leave = useLeave();
  return (
    <Sheet title={t('cityPicker.title')}>
      <CityChoice
        onChosen={({ id }) => {
          storeCityId(id);
          leave();
        }}
      />
    </Sheet>
  );
};
