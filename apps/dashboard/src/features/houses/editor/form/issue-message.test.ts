import { listingWriteSchema, staffPriceSchema } from '@uplink/contracts';
import { createTranslator } from '@uplink/i18n/messages';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { issueMessage } from './issue-message';

const { t } = createTranslator('en');

const firstIssue = (schema: z.ZodType, value: unknown) => {
  const [issue] = schema.safeParse(value, { reportInput: true }).error?.issues ?? [];
  if (!issue) throw new Error('Expected a broken rule.');
  return issue;
};

describe('issue words', () => {
  it('names a price rule by its code', () => {
    const price = { currency: 'USD', official: 100, ours: 200, terms: { kind: 'cash' } };
    expect(issueMessage(firstIssue(staffPriceSchema, price), t)).toBe(
      'Our price cannot be above the official price.',
    );
  });

  it('says a missing or empty value is needed', () => {
    expect(issueMessage(firstIssue(z.object({ a: z.int() }), {}), t)).toBe('This field is needed.');
    expect(issueMessage(firstIssue(z.object({ a: z.string().min(1) }), { a: '' }), t)).toBe(
      'This field is needed.',
    );
  });

  it('tells numbers, whole numbers and limits apart', () => {
    const count = z.object({ a: z.int().min(1).max(30) });
    expect(issueMessage(firstIssue(count, { a: Number.NaN }), t)).toBe('Enter a number.');
    expect(issueMessage(firstIssue(count, { a: 1.5 }), t)).toBe(
      'Enter a whole number, with no decimals.',
    );
    expect(issueMessage(firstIssue(count, { a: 0 }), t)).toBe('At least 1.');
    expect(issueMessage(firstIssue(count, { a: 31 }), t)).toBe('At most 30.');
    expect(issueMessage(firstIssue(z.object({ a: z.string().max(3) }), { a: 'long' }), t)).toBe(
      'At most 3 characters.',
    );
  });

  it('keeps amount limits out of sight, since they are in the smallest unit', () => {
    const price = { currency: 'USD', official: 0, ours: 1, terms: { kind: 'cash' } };
    expect(issueMessage(firstIssue(z.object({ price: staffPriceSchema }), { price }), t)).toBe(
      'Enter an amount, such as 120000.',
    );
  });

  it('names a wrong phone number on the owner', () => {
    const issue = listingWriteSchema
      .safeParse({ owner: { name: 'A', phone: '123' } }, { reportInput: true })
      .error?.issues.find(({ path }) => path.join('.') === 'owner.phone');
    expect(issue && issueMessage(issue, t)).toBe('This number is not complete or not correct.');
  });
});
