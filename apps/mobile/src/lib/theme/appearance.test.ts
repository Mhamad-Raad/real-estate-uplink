import { Appearance } from 'react-native';
import { storage } from '../storage';
import { applyStoredAppearance, changeAppearance } from './appearance';

const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation();

beforeEach(() => {
  storage.clearAll();
  setColorScheme.mockClear();
});

it('follows the phone until someone chooses', () => {
  applyStoredAppearance();
  expect(setColorScheme).toHaveBeenLastCalledWith('auto');
});

it('remembers the choice', () => {
  changeAppearance('light');
  expect(setColorScheme).toHaveBeenLastCalledWith('light');
  setColorScheme.mockClear();
  applyStoredAppearance();
  expect(setColorScheme).toHaveBeenLastCalledWith('light');
});

it('can go back to following the phone', () => {
  changeAppearance('dark');
  changeAppearance('system');
  expect(setColorScheme).toHaveBeenLastCalledWith('auto');
});

it('ignores a stored value it does not know', () => {
  storage.set('appearance', 'sepia');
  applyStoredAppearance();
  expect(setColorScheme).toHaveBeenLastCalledWith('auto');
});
