import { describe, expect, it } from 'vitest';
import tseslint from 'typescript-eslint';
import { logicalDirection } from '../eslint/index.js';
import { createLinter } from './lint.ts';

const parser = { files: ['**/*.tsx'], languageOptions: { parser: tseslint.parser } };
const lint = createLinter('app', [parser, ...logicalDirection]);
const check = (code: string) => lint('src/ui/value.tsx', code);
const RULE = 'uplink/logical-direction';

describe('logical direction rule', () => {
  it.each([
    '<a className="ml-4" />',
    '<a className="flex md:hover:-mr-2" />',
    '<a className="!pl-[3px]" />',
    '<a className="data-[side=left]:pr-2" />',
    '<a className="left-0" />',
    '<a className="rounded-tl-lg" />',
    '<a className="border-r" />',
    '<a className="text-right" />',
    '<a className={`pl-2 ${x}`} />',
    '<a style={{ left: 0 }} />',
    '<a contentContainerStyle={{ paddingRight: 4 }} />',
    'StyleSheet.create({ box: { right: 0 } })',
    'createStyles(({ color }) => ({ box: { right: 0, color: color.text } }))',
    'StyleSheet.create({ box: { borderTopLeftRadius: 4 } })',
  ])('rejects %s', async (code) => {
    expect(await check(code)).toEqual([RULE]);
  });

  it.each([
    '<a className="ms-4 pe-2 start-0 rounded-ss-lg border-e text-start" />',
    '<Sheet side="right">Turn left or right-click</Sheet>',
    '<a hitSlop={{ left: 8, right: 8 }} />',
    '<a style={{ start: 0, marginStart: 4 }} />',
    'const insets = { left: 0, right: 0 };',
  ])('accepts %s', async (code) => {
    expect(await check(code)).toEqual([]);
  });
});
