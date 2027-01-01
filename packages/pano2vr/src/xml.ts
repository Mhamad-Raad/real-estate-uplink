import { Pano2vrError } from './errors.ts';

export type XmlElement = {
  readonly name: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly children: readonly XmlElement[];
};

type OpenElement = { name: string; attributes: Map<string, string>; children: XmlElement[] };

/** Pano2VR nests four deep. */
const MAX_DEPTH = 32;
/** Elements and attributes together. A tour has a few hundred for each room. */
const MAX_PARTS = 100_000;

const NAME = /[A-Za-z_][\w:.-]*/y;
const SPACE = /[ \t\r\n]*/y;
const EQUALS = /[ \t\r\n]*=[ \t\r\n]*/y;

const NAMED_CHARACTERS = new Map([
  ['lt', '<'],
  ['gt', '>'],
  ['amp', '&'],
  ['quot', '"'],
  ['apos', "'"],
]);

const refuse = (): never => {
  throw new Pano2vrError('not_pano2vr');
};

const characterOf = (reference: string) => {
  const named = NAMED_CHARACTERS.get(reference);
  if (named !== undefined) return named;
  const [, hex, decimal] = /^#(?:x([\da-f]{1,6})|(\d{1,7}))$/i.exec(reference) ?? refuse();
  const code = hex === undefined ? Number(decimal) : Number.parseInt(hex, 16);
  const isSurrogate = code >= 0xd800 && code <= 0xdfff;
  return code === 0 || code > 0x10ffff || isSurrogate ? refuse() : String.fromCodePoint(code);
};

/** Only the five named characters and character numbers: there are no entities to expand. */
const decode = (text: string) =>
  text
    .replace(/[\t\r\n]/g, ' ')
    .replace(/&([^&;]{0,9})(;?)/g, (_, reference: string, end: string) =>
      end === '' ? refuse() : characterOf(reference),
    );

/** Walks the text once, always forwards, so the time it takes grows with its length only. */
class Reader {
  readonly #text: string;
  #at = 0;
  #parts = 0;

  constructor(text: string) {
    // A byte order mark is no part of the document.
    this.#text = text.startsWith('\uFEFF') ? text.slice(1) : text;
  }

  #skipPast(end: string) {
    const found = this.#text.indexOf(end, this.#at);
    if (found === -1) refuse();
    this.#at = found + end.length;
  }

  #match(pattern: RegExp) {
    pattern.lastIndex = this.#at;
    const found = pattern.exec(this.#text)?.[0] ?? refuse();
    this.#at += found.length;
    return found;
  }

  #takes(token: string) {
    if (!this.#text.startsWith(token, this.#at)) return false;
    this.#at += token.length;
    return true;
  }

  #count() {
    this.#parts += 1;
    if (this.#parts > MAX_PARTS) throw new Pano2vrError('too_large');
  }

  #attributes() {
    const attributes = new Map<string, string>();
    for (;;) {
      const space = this.#match(SPACE);
      if (this.#text.startsWith('>', this.#at) || this.#text.startsWith('/>', this.#at)) {
        return attributes;
      }
      if (space === '') refuse();
      const name = this.#match(NAME);
      this.#match(EQUALS);
      const quote = this.#text.charAt(this.#at);
      if (quote !== '"' && quote !== "'") refuse();
      const start = this.#at + 1;
      this.#at = start;
      this.#skipPast(quote);
      const value = this.#text.slice(start, this.#at - 1);
      if (value.includes('<') || attributes.has(name)) refuse();
      this.#count();
      attributes.set(name, decode(value));
    }
  }

  /** Moves to the next tag and past its `<`; false at the end of the text. */
  #nextTag(insideRoot: boolean): boolean {
    for (;;) {
      const next = this.#text.indexOf('<', this.#at);
      const between = this.#text.slice(this.#at, next === -1 ? undefined : next);
      if (!insideRoot && between.trim() !== '') refuse();
      if (next === -1) return false;
      this.#at = next + 1;
      if (this.#takes('?')) this.#skipPast('?>');
      else if (this.#takes('!--')) this.#skipPast('-->');
      else if (insideRoot && this.#takes('![CDATA[')) this.#skipPast(']]>');
      // What is left is a DOCTYPE or another declaration. A tour has none, and without them there
      // are no entities, no outside files and nothing that grows when it is read.
      else if (this.#takes('!')) refuse();
      else return true;
    }
  }

  read(): XmlElement {
    const open: OpenElement[] = [];
    let root: OpenElement | undefined;
    while (this.#nextTag(open.length > 0)) {
      if (this.#takes('/')) {
        if (this.#match(NAME) !== open.pop()?.name) refuse();
        this.#match(SPACE);
        if (!this.#takes('>')) refuse();
        continue;
      }
      const parent = open.at(-1);
      if (root !== undefined && parent === undefined) refuse();
      this.#count();
      const element = { name: this.#match(NAME), attributes: this.#attributes(), children: [] };
      root ??= element;
      parent?.children.push(element);
      if (this.#takes('/>')) continue;
      this.#takes('>');
      open.push(element);
      if (open.length > MAX_DEPTH) throw new Pano2vrError('too_large');
    }
    return root === undefined || open.length > 0 ? refuse() : root;
  }
}

/**
 * Reads the XML a Pano2VR tour is written in: elements, attributes and character references.
 * Comments, text and processing instructions are skipped, whatever is in them, so this is no check
 * that a file is well formed. Refused are a DOCTYPE, tags that do not match, broken attributes and
 * unknown references. `text` may come from anyone.
 */
export const readXml = (text: string): XmlElement => new Reader(text).read();
