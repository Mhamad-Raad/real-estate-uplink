import { reloadAppAsync } from 'expo';
import { I18nManager } from 'react-native';
import { storage } from '../storage';
import { changeLocale } from './change-locale';
import { readStoredLocale } from './stored-locale';
import { translator } from './translator';

jest.mock('expo', () => ({ reloadAppAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US' }] }));

const setDirection = (isRTL: boolean) => {
  jest.replaceProperty(I18nManager, 'isRTL', isRTL);
};

beforeEach(async () => {
  jest.restoreAllMocks();
  jest.mocked(reloadAppAsync).mockClear();
  jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => undefined);
  jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => undefined);
  storage.clearAll();
  await translator.changeLanguage('en');
});

it('starts in the language of the phone', () => {
  expect(readStoredLocale()).toBeNull();
  expect(translator.language).toBe('en');
});

it('restarts in right-to-left when Kurdish is chosen on a left-to-right phone', async () => {
  setDirection(false);
  await changeLocale('ckb');
  expect(readStoredLocale()).toBe('ckb');
  expect(I18nManager.forceRTL).toHaveBeenCalledWith(true);
  expect(reloadAppAsync).toHaveBeenCalledTimes(1);
});

it('switches between Kurdish and Arabic without a restart', async () => {
  setDirection(true);
  await changeLocale('ar');
  expect(translator.language).toBe('ar');
  expect(readStoredLocale()).toBe('ar');
  expect(reloadAppAsync).not.toHaveBeenCalled();
});

it('pins the direction even when nothing flips', async () => {
  setDirection(false);
  await changeLocale('en');
  expect(I18nManager.allowRTL).toHaveBeenCalledWith(false);
  expect(I18nManager.forceRTL).toHaveBeenCalledWith(false);
  expect(reloadAppAsync).not.toHaveBeenCalled();
});

it('ignores a stored value that is not a language', () => {
  storage.set('locale', 'ku');
  expect(readStoredLocale()).toBeNull();
});
