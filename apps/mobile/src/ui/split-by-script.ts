const ARABIC_WORDS = /([\u0600-\u06ff]+(?:\s+[\u0600-\u06ff]+)*)/;

/** Cuts "150,000 دینار" into its digits and its Kurdish or Arabic words. */
export const splitByScript = (text: string) =>
  text
    .split(ARABIC_WORDS)
    .map((part, index) => ({ text: part, isArabic: index % 2 === 1 }))
    .filter((part) => part.text !== '');
