const RIGHT_TO_LEFT_MARK = '\u200f';
const ARABIC = /\p{Script=Arabic}/u;
const STARTS_LATIN = /^\P{L}*\p{Script=Latin}/u;

const markLine = (line: string) =>
  STARTS_LATIN.test(line) && ARABIC.test(line) ? `${RIGHT_TO_LEFT_MARK}${line}` : line;

/**
 * Android ignores `writingDirection` and goes by the first letter of a line. A Kurdish or Arabic line
 * that starts with a Latin name would run from the left, with its full stop at the wrong end; an
 * invisible mark in front keeps it right to left.
 */
export const markRightToLeft = (text: string) => text.split('\n').map(markLine).join('\n');
