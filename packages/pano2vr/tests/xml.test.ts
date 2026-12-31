import { describe, expect, it } from 'vitest';
import { readXml } from '../src/xml.ts';

const codeOf = (xml: string) => {
  try {
    readXml(xml);
  } catch (error) {
    return error instanceof Error && 'code' in error ? error.code : error;
  }
  return 'read';
};

describe('readXml', () => {
  it('reads elements, attributes in both quotes, and character references', () => {
    const root = readXml(
      `\uFEFF<?xml version="1.0"?>\n<!-- <a> --><a x='1 "2"' y = "&lt;&amp;&#65;&#x1F600;&#xa;">text<b/><![CDATA[<c>]]><d ></d ></a>\n`,
    );
    expect(root.name).toBe('a');
    expect([...root.attributes]).toEqual([
      ['x', '1 "2"'],
      ['y', '<&A😀\n'],
    ]);
    expect(root.children.map(({ name }) => name)).toEqual(['b', 'd']);
  });

  it.each([
    ['nothing', ''],
    ['plain text', 'hello'],
    ['text before the root', 'x<a/>'],
    ['text after the root', '<a/>x'],
    ['two roots', '<a/><b/>'],
    ['an open element', '<a><b></b>'],
    ['elements closed in the wrong order', '<a><b></a></b>'],
    ['a tag cut short', '<a x="1"'],
    ['an attribute cut short', '<a x="1'],
    ['an attribute without quotes', '<a x=1/>'],
    ['an attribute without a value', '<a x/>'],
    ['attributes without a space', '<a x="1"y="2"/>'],
    ['the same attribute twice', '<a x="1" x="2"/>'],
    ['a tag inside an attribute', '<a x="<b>"/>'],
    ['an open comment', '<a><!-- </a>'],
    ['an open CDATA part', '<a><![CDATA[ </a>'],
    ['an unknown entity', '<a x="&bomb;"/>'],
    ['a bare ampersand', '<a x="a & b"/>'],
    ['character zero', '<a x="&#0;"/>'],
    ['half a character', '<a x="&#xD800;"/>'],
    ['a character past the last one', '<a x="&#x110000;"/>'],
  ])('refuses %s', (_, xml) => {
    expect(codeOf(xml)).toBe('not_pano2vr');
  });

  it.each([
    ['a DOCTYPE', '<!DOCTYPE a [<!ENTITY b "bbb">]><a x="&b;"/>'],
    ['a DOCTYPE in small letters', '<!doctype a SYSTEM "file:///etc/passwd"><a/>'],
    ['a DOCTYPE inside the root', '<a><!DOCTYPE b><b/></a>'],
    ['a loose entity', '<a><!ENTITY b "bbb"></a>'],
  ])('refuses %s, so no entity is ever expanded or fetched', (_, xml) => {
    expect(codeOf(xml)).toBe('not_pano2vr');
  });

  it('refuses deep nesting and more elements or attributes than any tour has', () => {
    expect(codeOf('<a>'.repeat(32) + '</a>'.repeat(32))).toBe('read');
    expect(codeOf('<a>'.repeat(100_000))).toBe('too_large');
    expect(codeOf(`<a>${'<b/>'.repeat(100_000)}</a>`)).toBe('too_large');
    const attributes = Array.from({ length: 100_000 }, (_, i) => ` a${String(i)}=""`).join('');
    expect(codeOf(`<a${attributes}/>`)).toBe('too_large');
  });

  it('takes time in step with the length, whatever the text is made of', () => {
    const texts = (size: number) => [
      `<a x="${'&'.repeat(size)}"/>`,
      `<a x="${'&amp;'.repeat(size / 5)}"/>`,
      `<a x="${' '.repeat(size)}`,
      `<a ${' '.repeat(size)}`,
      `<a x${' '.repeat(size)}`,
      `<${'a'.repeat(size)}`,
      `<a>${'<!---->'.repeat(size / 7)}</a>`,
      `<a>${'<!--'.repeat(size / 4)}`,
      `<a>${'<?'.repeat(size / 2)}`,
      '<a>'.repeat(size / 3),
      `<a>${'<'.repeat(size)}`,
    ];
    const timeOf = (text: string) => {
      const start = performance.now();
      codeOf(text);
      return performance.now() - start;
    };
    /** The quickest of a few runs, so a busy machine changes little. */
    const quickest = (text: string) => Math.min(...Array.from({ length: 4 }, () => timeOf(text)));
    // The small pair first: a walk that is much too slow fails there, in seconds and not in minutes.
    for (const size of [4 * 1024, 32 * 1024]) {
      const short = texts(size);
      for (const [index, long] of texts(16 * size).entries()) {
        // 16 times the length: about 16 times as long, or 256 for a walk that starts over and over.
        // Under a millisecond the clock says little, so that counts as one.
        const limit = 64 * Math.max(1, quickest(short[index] ?? ''));
        const time = timeOf(long);
        const best = time < limit ? time : quickest(long);
        expect(best, `text ${String(index)} of ${String(16 * size)}`).toBeLessThan(limit);
      }
    }
  });
});
