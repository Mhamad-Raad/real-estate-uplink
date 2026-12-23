import { beforeAll, describe, expect, it } from 'vitest';
import { base } from '../eslint/index.js';
import { createLinter } from './lint.ts';

const lint = createLinter('app', base);
const check = (code: string) => lint('src/ui/value.ts', code);

// The first check starts the TypeScript checker, which is slow on a busy machine.
beforeAll(async () => {
  await check('export const x = 1;\n');
}, 60_000);

describe('base rules', () => {
  it.each([
    ['export const x: any = 1;', '@typescript-eslint/no-explicit-any'],
    ['export const x = 1 as unknown as string;', 'no-restricted-syntax'],
    ['// @ts-ignore\nexport const x = 1;', '@typescript-eslint/ban-ts-comment'],
    [
      '// @ts-expect-error: no link\nexport const x: string = 1;',
      '@typescript-eslint/ban-ts-comment',
    ],
    ["console.log('x');", 'no-console'],
    ['export const f = () => { try { f(); } catch {} };', 'no-empty'],
    [
      "export const f = (x: 'a' | 'b') => { switch (x) { case 'a': return 1; } return 2; };",
      '@typescript-eslint/switch-exhaustiveness-check',
    ],
    ['export const f = () => { Promise.resolve(1); };', '@typescript-eslint/no-floating-promises'],
    ["export { db } from '@uplink/db';", 'no-restricted-imports'],
    ["export { db } from '@uplink/db/testing';", 'no-restricted-imports'],
  ])('rejects %s', async (code, rule) => {
    expect(await check(code)).toContain(rule);
  });

  it('accepts clean code', async () => {
    expect(await check('export const double = (x: number) => x * 2;\n')).toEqual([]);
  });
});
