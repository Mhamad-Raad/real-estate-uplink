import { allowBreakAfterHyphen, markRightToLeft } from './android-text';

const MARK = '\u200f';

describe('markRightToLeft', () => {
  it('marks a Kurdish line that starts with a Latin name', () => {
    const text = 'Uplink Real Estate یارمەتیت دەدات.';
    expect(markRightToLeft(text)).toBe(`${MARK}${text}`);
    expect(markRightToLeft(`360° Uplink یارمەتیت دەدات.`)).toBe(
      `${MARK}360° Uplink یارمەتیت دەدات.`,
    );
  });

  it('looks at each line by itself', () => {
    expect(markRightToLeft('سەرەکی\nUplink لە سلێمانی')).toBe(`سەرەکی\n${MARK}Uplink لە سلێمانی`);
  });

  it.each(['دەربارەی Uplink', 'Uplink Studio', '$1,200', ''])('leaves %j alone', (text) => {
    expect(markRightToLeft(text)).toBe(text);
  });
});

describe('allowBreakAfterHyphen', () => {
  it('lets a long word with a hyphen wrap at the hyphen', () => {
    expect(allowBreakAfterHyphen('Three-bedroom flat')).toBe('Three-\u200bbedroom flat');
  });

  it.each(['UPL-0001', 'a - b', '-5', ''])('leaves %j alone', (text) => {
    expect(allowBreakAfterHyphen(text)).toBe(text);
  });
});
