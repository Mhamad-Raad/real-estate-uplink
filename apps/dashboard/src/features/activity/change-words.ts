import { currencySchema, type Money } from '@uplink/contracts';

const KNOWN_FIELDS = [
  'status',
  'assignedTo',
  'notes',
  'listingId',
  'role',
  'isActive',
  'sortOrder',
  'usdToIqd',
  'ours',
  'official',
  'terms',
  'archived',
  'photos',
  'featured',
] as const;

/** Fields whose values mean nothing to a reader (ids, payment plans) or are not in the log. */
const CHANGE_ONLY: readonly string[] = ['listingId', 'terms', 'photos', 'featured'];

export type KnownField = (typeof KNOWN_FIELDS)[number];

/** Fields the log names in plain words; any other is shown as it is stored. */
export const isKnownField = (field: string): field is KnownField =>
  KNOWN_FIELDS.some((known) => known === field);

/** Whether the log says only that the field changed, without its values. */
export const isChangeOnly = (field: string) => CHANGE_ONLY.includes(field);

export type ChangeValue = string | number | boolean | null;

/** Money as the log stores it: "<amount in the smallest unit> <currency>", such as "12000000 USD". */
export const moneyOf = (value: ChangeValue): Money | undefined => {
  if (typeof value !== 'string') return undefined;
  const [amount, code] = value.split(' ');
  const currency = currencySchema.safeParse(code);
  if (amount === undefined || !/^\d+$/.test(amount) || !currency.success) return undefined;
  return { amount: Number(amount), currency: currency.data };
};

export type ValueWords = {
  readonly nothing: string;
  readonly yes: string;
  readonly no: string;
  readonly number: (value: number) => string;
  readonly money: (money: Money) => string;
  /** The word for a stored code in this field (a status, a role), when there is one. */
  readonly code: (field: string, value: string) => string | undefined;
  /** A team member's name for an id, when the field holds one. */
  readonly memberName: (id: string) => string | undefined;
};

/** One value of a change, as people read it: names, words for codes, money, Latin digits. */
export const valueText = (field: string, value: ChangeValue, words: ValueWords): string => {
  if (value === null || value === '') return words.nothing;
  if (typeof value === 'boolean') return value ? words.yes : words.no;
  if (typeof value === 'number') return words.number(value);
  const money = moneyOf(value);
  if (money) return words.money(money);
  if (field === 'assignedTo') return words.memberName(value) ?? value;
  return words.code(field, value) ?? value;
};
