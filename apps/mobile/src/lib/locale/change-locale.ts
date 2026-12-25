import { directionOf, type Locale } from '@uplink/i18n';
import { reloadAppAsync } from 'expo';
import { I18nManager } from 'react-native';
import { storeLocale } from './stored-locale';
import { translator } from './translator';

/** Whether switching to this language flips the reading direction, which restarts the app. */
export const needsRestartFor = (locale: Locale) =>
  I18nManager.isRTL !== (directionOf(locale) === 'rtl');

/** Saves the language and shows it. Restarts the app when the reading direction flips. */
export const changeLocale = async (locale: Locale) => {
  const isRtl = directionOf(locale) === 'rtl';
  const needsRestart = needsRestartFor(locale);

  // Set even when nothing flips, so the phone's own language can never change the direction.
  I18nManager.allowRTL(isRtl);
  I18nManager.forceRTL(isRtl);

  if (needsRestart) {
    storeLocale(locale);
    await reloadAppAsync('Language changed');
    return;
  }
  await translator.changeLanguage(locale);
  storeLocale(locale);
};
