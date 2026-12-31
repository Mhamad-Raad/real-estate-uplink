import { createTranslator } from '@uplink/i18n/messages';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import type { ReactElement } from 'react';
import { Button } from './button';
import { ListingCard, type ListingCardData } from './listing-card';
import { PhoneField } from './phone-field';
import { PriceTag } from './price-tag';

const show = (element: ReactElement) =>
  render(<I18nextProvider i18n={createTranslator('en')}>{element}</I18nextProvider>);

const plain = (text: unknown) => String(text).replace(/[\u2066-\u2069]/g, '');
const usd = (dollars: number) => ({ amount: dollars * 100, currency: 'USD' as const });

const listing: ListingCardData = {
  title: 'White villa',
  area: 'Sarchnar',
  photo: 1,
  facts: { bedrooms: 4, bathrooms: 1, sizeM2: 300 },
  price: { ours: usd(228_000), terms: { kind: 'cash' } },
  hasTour: true,
};

describe('PriceTag', () => {
  it('says both prices and the saving when ours is lower', async () => {
    const discount = { official: usd(240_000), savings: usd(12_000) };
    await show(<PriceTag price={{ ...listing.price, discount }} />);
    expect(plain(screen.getByLabelText(/Price through us/).props.accessibilityLabel)).toBe(
      'Official price: $240,000. Price through us: $228,000. You save $12,000',
    );
  });

  it('shows one price when there is no saving', async () => {
    await show(<PriceTag price={listing.price} />);
    expect(screen.queryByText(/You save/)).toBeNull();
    expect(screen.queryByLabelText(/Official price/)).toBeNull();
  });

  it('explains installments and rent', async () => {
    const terms = {
      kind: 'installments' as const,
      down: usd(30_000),
      monthly: usd(800),
      months: 60,
    };
    const { unmount } = await show(<PriceTag price={{ ours: usd(78_000), terms }} />);
    expect(plain(screen.getByLabelText(/down/).props.accessibilityLabel)).toContain(
      '$30,000 down · $800 / month · 60\u00a0months',
    );
    await unmount();
    await show(<PriceTag price={{ ours: usd(600), terms: { kind: 'rent', period: 'monthly' } }} />);
    expect(plain(screen.getByLabelText(/month/).props.accessibilityLabel)).toContain(
      '$600 / month',
    );
  });
});

describe('ListingCard', () => {
  it('is one stop for screen readers, with the save button beside it', async () => {
    const onPress = jest.fn();
    const onToggleSaved = jest.fn();
    await show(
      <ListingCard
        listing={listing}
        isSaved={false}
        onPress={onPress}
        onToggleSaved={onToggleSaved}
      />,
    );
    const card = screen.getByRole('button', { name: /White villa/ });
    expect(plain(card.props.accessibilityLabel)).toBe(
      'White villa, Sarchnar, Price through us: $228,000, 4 bedrooms, 1 bathroom, 300 m², Has a 360° tour',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save this house' }));
    expect(onToggleSaved).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('says the official price and the saving too', async () => {
    const discount = { official: usd(240_000), savings: usd(12_000) };
    await show(
      <ListingCard
        listing={{ ...listing, price: { ...listing.price, discount } }}
        isSaved={false}
        onPress={jest.fn()}
        onToggleSaved={jest.fn()}
      />,
    );
    const card = screen.getByRole('button', { name: /White villa/ });
    expect(plain(card.props.accessibilityLabel)).toContain(
      'Sarchnar, Official price: $240,000, Price through us: $228,000, You save $12,000, 4 bedrooms',
    );
  });
});

describe('Button', () => {
  it('cannot be pressed twice while it is loading', async () => {
    const onPress = jest.fn();
    await show(<Button label="Send" isLoading onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Send' });
    expect(button).toBeBusy();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('PhoneField', () => {
  const Form = () => {
    const [phone, setPhone] = useState('');
    return <PhoneField value={phone} onChangeText={setPhone} />;
  };

  it('turns Kurdish and Arabic digits into 0–9 while typing', async () => {
    await show(<Form />);
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '٠٧٥٠۱۲۳');
    expect(screen.getByDisplayValue('0750123')).toBeOnTheScreen();
  });

  it('waits until the person leaves the field before it complains', async () => {
    await show(<Form />);
    const input = screen.getByLabelText('Mobile number');
    await fireEvent.changeText(input, '0750');
    expect(screen.queryByText(/not complete/)).toBeNull();
    await fireEvent(input, 'blur');
    expect(screen.getByText(/not complete/)).toBeOnTheScreen();
  });
});
