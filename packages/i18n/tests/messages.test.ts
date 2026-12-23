import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOCALES } from '../src/index.ts';
import { arParts } from '../src/messages/ar/index.ts';
import { ckbParts } from '../src/messages/ckb/index.ts';
import { composeMessages } from '../src/messages/compose.ts';
import { enParts } from '../src/messages/en/index.ts';
import { createTranslator, messages } from '../src/messages/index.ts';
import { createTranslatorFrom } from '../src/messages/translator.ts';
import { pluralForm, pluralForms } from '../src/plural-form.ts';

const PLURAL = /_(zero|one|two|few|many|other)$/;

const flatten = (node: object, path = ''): [string, string][] =>
  Object.entries(node).flatMap(([key, value]: [string, unknown]) => {
    const name = path ? `${path}.${key}` : key;
    return typeof value === 'object' && value !== null
      ? flatten(value, name)
      : [[name, String(value)] as [string, string]];
  });

const baseKeys = (entries: [string, string][]) =>
  [...new Set(entries.map(([key]) => key.replace(PLURAL, '')))].sort();

const variables = (text: string) => [...text.matchAll(/{{(\w+)}}/g)].map(([, name]) => name).sort();

const english = flatten(messages.en);

describe.each(LOCALES)('%s messages', (locale) => {
  const entries = flatten(messages[locale]);

  it('has the same keys as English', () => {
    expect(baseKeys(entries)).toEqual(baseKeys(english));
  });

  it('has no empty text', () => {
    expect(entries.filter(([, text]) => text.trim() === '')).toEqual([]);
  });

  const expected = new Map(english.map(([key, text]) => [key, variables(text)]));

  it('uses the same variables as English', () => {
    const plain = entries.filter(([key]) => !PLURAL.test(key));
    for (const [key, text] of plain) expect(variables(text), key).toEqual(expected.get(key));
  });

  it('uses the English variables in every plural form', () => {
    // A form for one exact number may leave the count out ("شهر واحد"), never another variable.
    for (const [key, text] of entries.filter(([name]) => PLURAL.test(name))) {
      const english = expected.get(key.replace(PLURAL, '_other'));
      if (english === undefined) throw new Error(`${key} has no English words`);
      const needed = english.filter((name) => name !== 'count');
      expect(english, key).toEqual(expect.arrayContaining(variables(text)));
      expect(variables(text), key).toEqual(expect.arrayContaining(needed));
    }
  });

  it('has every plural form the language needs', () => {
    const forms = pluralForms(locale);
    const keys = new Set(entries.map(([key]) => key));
    const plurals = [...keys].filter((key) => PLURAL.test(key)).map((k) => k.replace(PLURAL, ''));
    for (const base of new Set(plurals)) {
      for (const form of forms) expect(keys, `${base}_${form}`).toContain(`${base}_${form}`);
    }
  });

  it('shows digits as 0–9', () => {
    expect(entries.filter(([, text]) => /[\u0660-\u0669\u06f0-\u06f9]/.test(text))).toEqual([]);
  });
});

describe.each(LOCALES)('%s plural forms', (locale) => {
  it('match the Unicode rules', () => {
    const unicode = new Intl.PluralRules(locale);
    const counts = Array.from({ length: 1001 }, (_, count) => count);
    expect(counts.map((count) => pluralForm(count, locale))).toEqual(
      counts.map((count) => unicode.select(count)),
    );
    expect([...pluralForms(locale)].sort()).toEqual(
      [...unicode.resolvedOptions().pluralCategories].sort(),
    );
  });
});

describe('translator', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fills in variables without escaping them', () => {
    const { t } = createTranslator('en');
    expect(t('price.savings', { amount: '$1 & more' })).toBe('You save $1 & more');
  });

  it.each(['with', 'without'])('picks the Arabic plural form on phones %s plural rules', (has) => {
    if (has === 'without') vi.stubGlobal('Intl', { ...Intl, PluralRules: undefined });
    const { t } = createTranslator('ar');
    expect([1, 2, 5, 60].map((count) => t('units.months', { count }))).toEqual([
      'شهر واحد',
      'شهران',
      '5 أشهر',
      '60 شهراً',
    ]);
  });
});

describe.each(LOCALES)('%s feature files', (locale) => {
  const parts: Readonly<Record<string, object>> = { ckb: ckbParts, ar: arParts, en: enParts }[
    locale
  ];

  it('all end up in the messages, none replaced by another', () => {
    const expected = Object.values(parts).flatMap((part): [string, unknown][] =>
      Object.entries(part),
    );
    expect(Object.keys(messages[locale])).toHaveLength(expected.length);
    for (const [namespace, words] of expected) {
      expect(messages[locale], namespace).toHaveProperty([namespace], words);
    }
  });

  it('match the Kurdish feature files', () => {
    const namespacesOf = (all: Readonly<Record<string, object>>) =>
      Object.fromEntries(Object.entries(all).map(([part, words]) => [part, Object.keys(words)]));
    expect(namespacesOf(parts)).toEqual(namespacesOf(ckbParts));
  });
});

describe('composing feature files', () => {
  it('stops when two files hold the same words', () => {
    expect(() =>
      composeMessages({ home: { home: { title: 'a' } }, other: { home: { title: 'b' } } }),
    ).toThrow('The "home" words are in both "home" and "other".');
  });
});

describe('createTranslatorFrom', () => {
  it('works with the words of one language only', () => {
    const translate = createTranslatorFrom('en', { en: messages.en }).t;
    expect(translate('states.errorTitle')).toBe(messages.en.states.errorTitle);
    expect(translate('states.errorTitle')).toBe(createTranslator('en').t('states.errorTitle'));
  });

  it('keeps the plural rules of the language', () => {
    const translate = createTranslatorFrom('ar', { ar: messages.ar }).t;
    const full = createTranslator('ar').t;
    for (const count of [0, 1, 2, 5, 11, 100]) {
      expect(translate('dashboardOverview.chart.leadsCount', { count, value: String(count) })).toBe(
        full('dashboardOverview.chart.leadsCount', { count, value: String(count) }),
      );
    }
  });
});
