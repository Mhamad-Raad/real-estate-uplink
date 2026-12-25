import type { Locale } from '@uplink/i18n';
import type { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import { needsRestartFor } from '@/lib/locale';
import { hasUnsavedSubmission } from '../submit';

type Translate = ReturnType<typeof useTranslation>['t'];

/**
 * Resolves whether the language should change. A switch that flips the reading direction restarts
 * the app, which loses a half-filled form, so that case asks first.
 */
export const askBeforeLanguageChange = (next: Locale, current: Locale, t: Translate) =>
  new Promise<boolean>((resolve) => {
    if (next === current) {
      resolve(false);
      return;
    }
    if (!needsRestartFor(next) || !hasUnsavedSubmission()) {
      resolve(true);
      return;
    }
    Alert.alert(
      t('settings.restartTitle'),
      t('settings.restartBody'),
      [
        {
          text: t('actions.cancel'),
          style: 'cancel',
          onPress: () => {
            resolve(false);
          },
        },
        {
          text: t('settings.restartConfirm'),
          style: 'destructive',
          onPress: () => {
            resolve(true);
          },
        },
      ],
      {
        cancelable: true,
        onDismiss: () => {
          resolve(false);
        },
      },
    );
  });
