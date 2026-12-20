import { toLatinDigits } from './digits.ts';

const MARKS =
  /[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06dc\u06df-\u06e8\u06ea-\u06ed]/g;
const INVISIBLE = /[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const NOT_LETTER_OR_DIGIT = /[^0-9a-z\u0620-\u0669\u066e-\u06d3\u06d5\u06ee-\u06ff]+/g;

/** Letters people swap because of their keyboard, or because the sounds are close. */
const SAME_LETTER: Record<string, string> = {
  ي: 'ی',
  ى: 'ی',
  ێ: 'ی',
  ك: 'ک',
  ە: 'ه',
  ة: 'ه',
  ھ: 'ه',
  ہ: 'ه',
  ۆ: 'و',
  ڕ: 'ر',
  ڵ: 'ل',
  ٱ: 'ا',
};

/**
 * The one form used to store and look up search text, so that spelling and keyboard
 * differences in Kurdish and Arabic do not hide a result. Never show it to people.
 */
export const normalizeSearchText = (text: string) =>
  toLatinDigits(text)
    .normalize('NFKC')
    .replace(INVISIBLE, '')
    .toLowerCase()
    // Kurdish writes ئ before a vowel at the start of a word; many people leave it out.
    .replace(/(^|[^\u0620-\u06ff])\u0626/g, '$1')
    .normalize('NFKD')
    .replace(MARKS, '')
    .replace(/[\u0620-\u06ff]/g, (letter) => SAME_LETTER[letter] ?? letter)
    .replace(/وو/g, 'و')
    .replace(NOT_LETTER_OR_DIGIT, ' ')
    .trim();
