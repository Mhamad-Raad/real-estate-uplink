import { createTranslator } from '@uplink/i18n/messages';
import { describe, expect, it } from 'vitest';
import { isChangeOnly, isKnownField, moneyOf, valueText } from './change-words';

const words = {
  nothing: 'nothing',
  yes: 'yes',
  no: 'no',
  number: (value: number) => value.toLocaleString('en-u-nu-latn'),
  money: ({ amount, currency }: { amount: number; currency: string }) =>
    `${currency} ${String(amount)}`,
  code: (field: string, value: string) =>
    field === 'status' && value === 'won' ? 'Won' : undefined,
  memberName: (id: string) => (id === 'staff-1' ? 'Aram Sample' : undefined),
};

describe('valueText', () => {
  it('reads empty, yes and no, and numbers', () => {
    expect(valueText('notes', null, words)).toBe('nothing');
    expect(valueText('notes', '', words)).toBe('nothing');
    expect(valueText('isActive', false, words)).toBe('no');
    expect(valueText('usdToIqd', 1480, words)).toBe('1,480');
  });

  it('names people and codes, and keeps what it has no word for', () => {
    expect(valueText('assignedTo', 'staff-1', words)).toBe('Aram Sample');
    expect(valueText('assignedTo', 'staff-9', words)).toBe('staff-9');
    expect(valueText('status', 'won', words)).toBe('Won');
    expect(valueText('notes', 'Call after six', words)).toBe('Call after six');
  });

  it('formats logged money', () => {
    expect(valueText('ours', '12000000 USD', words)).toBe('USD 12000000');
  });
});

describe('moneyOf', () => {
  it('reads only the logged money shape', () => {
    expect(moneyOf('250000000 IQD')).toEqual({ amount: 250_000_000, currency: 'IQD' });
    expect(moneyOf('12 EUR')).toBeUndefined();
    expect(moneyOf('Call after 6 USD')).toBeUndefined();
    expect(moneyOf(12)).toBeUndefined();
  });
});

describe('fields', () => {
  it('knows the fields the log names, and which only say "changed"', () => {
    expect(isKnownField('assignedTo')).toBe(true);
    expect(isKnownField('somethingNew')).toBe(false);
    expect(isChangeOnly('terms')).toBe(true);
    // The log holds no values for these two: "nothing to nothing" would say nothing.
    expect(isChangeOnly('photos')).toBe(true);
    expect(isChangeOnly('featured')).toBe(true);
    expect(isChangeOnly('status')).toBe(false);
  });
});

describe('the activity line of a change', () => {
  it('says a status that starts with its own preposition once in Kurdish', () => {
    const { t } = createTranslator('ckb');
    const before = t('dashboardHouses.status.in_review');
    const after = t('dashboardHouses.status.published');
    expect(t('dashboardActivity.change', { field: 'بار', before, after })).toBe(
      'بار: لە پشکنیندا بۆ بڵاوکراوە',
    );
  });
});
