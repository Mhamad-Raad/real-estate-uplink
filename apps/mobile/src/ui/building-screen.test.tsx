import { fireEvent, render, screen } from '@testing-library/react-native';
import { createTranslator } from '@uplink/i18n/messages';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BuildingScreen, BuildingSheet } from './building-screen';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const show = (element: ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <I18nextProvider i18n={createTranslator('en')}>{element}</I18nextProvider>
    </SafeAreaProvider>,
  );

describe('BuildingScreen', () => {
  it('shows the title, the being-built message and the links onward', async () => {
    const onPress = jest.fn();
    await show(<BuildingScreen title="Saved" links={[{ label: 'Browse houses', onPress }]} />);
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(screen.getByText('We are building this screen')).toBeTruthy();
    await fireEvent.press(screen.getByText('Browse houses'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('shows Back only when there is somewhere to go back to', async () => {
    const onBack = jest.fn();
    const view = await show(<BuildingScreen title="Terms" />);
    expect(screen.queryByText('Back')).toBeNull();
    await view.rerender(
      <SafeAreaProvider initialMetrics={METRICS}>
        <I18nextProvider i18n={createTranslator('en')}>
          <BuildingSheet title="Terms" onBack={onBack} />
        </I18nextProvider>
      </SafeAreaProvider>,
    );
    await fireEvent.press(screen.getByText('Back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
