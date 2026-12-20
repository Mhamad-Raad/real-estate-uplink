import { formatMoney } from '@uplink/i18n';
import { splitByScript } from './split-by-script';

it('separates digits from Kurdish and Arabic words', () => {
  expect(splitByScript('150,000 دینار')).toEqual([
    { text: '150,000 ', isArabic: false },
    { text: 'دینار', isArabic: true },
  ]);
});

it('keeps words together', () => {
  expect(splitByScript('مانگانە زۆر 600')).toEqual([
    { text: 'مانگانە زۆر', isArabic: true },
    { text: ' 600', isArabic: false },
  ]);
});

it('never loses a character, direction marks included', () => {
  const price = formatMoney({ amount: 150_000_000, currency: 'IQD' }, 'ckb');
  expect(
    splitByScript(price)
      .map(({ text }) => text)
      .join(''),
  ).toBe(price);
});

it('leaves plain prices whole', () => {
  expect(splitByScript('$120,000')).toEqual([{ text: '$120,000', isArabic: false }]);
});
