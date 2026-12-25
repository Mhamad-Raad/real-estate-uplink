const LEFT_TO_RIGHT = '\u2066';
const FIRST_STRONG = '\u2068';
const END = '\u2069';

/** Keeps a code, price or phone number in left-to-right order inside Kurdish or Arabic text. */
export const isolateLtr = (text: string) => `${LEFT_TO_RIGHT}${text}${END}`;

/** Keeps text in its own direction, whatever surrounds it. */
export const isolate = (text: string) => `${FIRST_STRONG}${text}${END}`;

/*
 * Direction marks, embeddings, overrides and isolates that pasted text often carries (a name copied
 * from a right-to-left chat, for one). Joiners stay: Kurdish and Arabic spelling can need them.
 */
const DIRECTION_MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

/** Text people typed or pasted, without the invisible direction marks the contracts refuse. */
export const removeDirectionMarks = (text: string) => text.replace(DIRECTION_MARKS, '');
