import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler } from 'react-native';
import { submitForm } from './form-store';
import type { Step } from './submission-form';

/**
 * Android's back button walks back through the steps before it leaves the tab. While a send is on
 * its way it does nothing, as the on-screen Back does.
 */
export const useStepBackButton = (previous: Step | undefined, isSending: boolean) => {
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (isSending) return true;
        if (previous === undefined) return false;
        submitForm.goTo(previous);
        return true;
      });
      return () => {
        subscription.remove();
      };
    }, [previous, isSending]),
  );
};
