import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Screen } from '@/ui';
import { CityChoice } from '../city/city-choice';
import { useLeave } from '../city/use-leave';
import { storeCityId, useCityId } from '../first-launch';
import { takeHouseLink } from '../house-link';

/**
 * The city step of the first launch, then Home, or the house whose link opened the app. Opened
 * later from the app (Settings), it changes the city and goes back.
 */
export const CityScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const cityId = useCityId();
  const [isFirstLaunch] = useState(cityId === null);
  const leave = useLeave();
  // The stored choice opens the app. Waits for the render that also opens the app's routes.
  useEffect(() => {
    if (isFirstLaunch && cityId !== null) router.replace(takeHouseLink() ?? '/');
  }, [cityId, isFirstLaunch, router]);
  return (
    <Screen title={t('cityPicker.title')}>
      <CityChoice
        onChosen={({ id }) => {
          storeCityId(id);
          if (!isFirstLaunch) leave();
        }}
      />
      {!isFirstLaunch && <Button variant="ghost" label={t('actions.back')} onPress={leave} />}
    </Screen>
  );
};
