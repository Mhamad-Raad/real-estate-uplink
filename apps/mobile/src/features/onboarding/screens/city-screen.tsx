import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Screen } from '@/ui';
import { CityChoice } from '../city/city-choice';
import { storeCityId, useCityId } from '../first-launch';

/**
 * The city step of the first launch. Opened later from the app (Settings), it changes the city
 * and goes back.
 */
export const CityScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const cityId = useCityId();
  const [isFirstLaunch] = useState(cityId === null);
  // The stored choice opens the app. Waits for the render that also opens the app's routes.
  useEffect(() => {
    if (isFirstLaunch && cityId !== null) router.replace('/');
  }, [cityId, isFirstLaunch, router]);
  return (
    <Screen title={t('cityPicker.title')}>
      <CityChoice
        onChosen={({ id }) => {
          storeCityId(id);
          if (!isFirstLaunch) router.back();
        }}
      />
      {!isFirstLaunch && (
        <Button
          variant="ghost"
          label={t('actions.back')}
          onPress={() => {
            router.back();
          }}
        />
      )}
    </Screen>
  );
};
