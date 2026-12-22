import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler } from 'react-native';
import { submitForm } from './form-store';
import type { Step } from './submission-form';

/** Android's back button walks back through the steps before it leaves the tab. */
export const useStepBackButton = (previous: Step | undefined) => {
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (previous === undefined) return false;
        submitForm.goTo(previous);
        return true;
      });
      return () => {
        subscription.remove();
      };
    }, [previous]),
  );
};
