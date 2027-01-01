import { createTranslator } from '@uplink/i18n/messages';
import { describe, expect, it } from 'vitest';
import { changeLines } from './history-change';

const { t } = createTranslator('en');
const context = { t, locale: 'en' } as const;
const plain = (lines: string[]) => lines.map((text) => text.replace(/[\u2066-\u2069]/g, ''));

describe('history change words', () => {
  it('shows price changes as money, each side in its own currency', () => {
    const lines = changeLines(
      [
        {
          field: 'official',
          before: { amount: 150_000_000, currency: 'IQD' },
          after: { amount: 11_000_000, currency: 'USD' },
        },
      ],
      context,
    );
    expect(plain(lines)).toEqual(['Official price: from 150,000,000 IQD to $110,000']);
  });

  it('says a status that starts with its own preposition once in Kurdish', () => {
    const inKurdish = { t: createTranslator('ckb').t, locale: 'ckb' } as const;
    const change = { field: 'status', before: 'in_review', after: 'published' } as const;
    expect(changeLines([change], inKurdish)).toEqual(['بار: لە پشکنیندا بۆ بڵاوکراوە']);
  });

  it('puts the values first, then names the other parts in one line', () => {
    const lines = changeLines(
      [
        { field: 'terms' },
        { field: 'status', before: 'in_review', after: 'published' },
        { field: 'photos' },
      ],
      context,
    );
    expect(lines).toEqual([
      'Status: from In review to Published',
      'Changed: Payment terms, Photo order',
    ]);
  });

  it('has no line when nothing is named', () => {
    expect(changeLines([], context)).toEqual([]);
  });
});
