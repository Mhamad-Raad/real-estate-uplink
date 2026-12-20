const LEFT_TO_RIGHT = '\u2066';
const FIRST_STRONG = '\u2068';
const END = '\u2069';

/** Keeps a code, price or phone number in left-to-right order inside Kurdish or Arabic text. */
export const isolateLtr = (text: string) => `${LEFT_TO_RIGHT}${text}${END}`;

/** Keeps text in its own direction, whatever surrounds it. */
export const isolate = (text: string) => `${FIRST_STRONG}${text}${END}`;
