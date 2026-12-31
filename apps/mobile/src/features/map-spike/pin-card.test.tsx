import { fireEvent, render, screen } from '@testing-library/react-native';
import { createTranslator } from '@uplink/i18n/messages';
import { I18nextProvider } from 'react-i18next';
import { PinCard } from './pin-card';
import type { SamplePin } from './sample-pins';

// The kit's slider loads the gesture library, which starts native work these tests cannot do.
jest.mock('react-native-gesture-handler', () => ({}));

const pin: SamplePin = {
  id: 'slemani-0',
  code: 'UPL-0001',
  lngLat: [45.43, 35.56],
  precision: 'exact',
  price: { amount: 12_000_000, currency: 'USD' },
  type: 'house',
  bedrooms: 3,
};

it('says the price, kind of house and code, and closes', async () => {
  const onClose = jest.fn();
  await render(
    <I18nextProvider i18n={createTranslator('en')}>
      <PinCard pin={pin} onClose={onClose} />
    </I18nextProvider>,
  );
  const label = String(screen.getByTestId('map-pin-card').props.accessibilityLabel);
  expect(label.replace(/[\u2066-\u2069]/g, '')).toBe('$120,000. House · 3 bedrooms. UPL-0001');
  await fireEvent.press(screen.getByLabelText('Close'));
  expect(onClose).toHaveBeenCalled();
});
