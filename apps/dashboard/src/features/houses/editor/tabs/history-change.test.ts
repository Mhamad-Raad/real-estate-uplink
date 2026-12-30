import { createTranslator } from '@uplink/i18n/messages';
import { describe, expect, it } from 'vitest';
import { changeText } from './history-change';

const { t } = createTranslator('en');
const context = { t, locale: 'en', currency: 'USD' } as const;
const plain = (text: string | undefined) => text?.replace(/[\u2066-\u2069]/g, '');

describe('history change words', () => {
  it('shows price changes as money, with or without the logged currency', () => {
    expect(
      plain(changeText({ field: 'ours', before: '23300000 USD', after: 22_800_000 }, context)),
    ).toBe('Our price: from $233,000 to $228,000');
    expect(
      plain(changeText({ field: 'official', before: '150000000 IQD', after: null }, context)),
    ).toBe('Official price: from 150,000,000 IQD to nothing');
  });

  it('says a status that starts with its own preposition once in Kurdish', () => {
    const inKurdish = { ...context, t: createTranslator('ckb').t, locale: 'ckb' } as const;
    const change = { field: 'status', before: 'in_review', after: 'published' };
    expect(changeText(change, inKurdish)).toBe('بار: لە پشکنیندا بۆ بڵاوکراوە');
  });

  it('puts statuses in words and names other changes without values', () => {
    expect(changeText({ field: 'status', before: 'in_review', after: 'published' }, context)).toBe(
      'Status: from In review to Published',
    );
    expect(changeText({ field: 'terms', before: '{}', after: '{}' }, context)).toBe(
      'The payment terms changed',
    );
    expect(changeText({ field: 'assignedTo', before: null, after: 'x' }, context)).toBeUndefined();
  });
});
