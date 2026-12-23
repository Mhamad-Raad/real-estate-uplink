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
] as const;

export type KnownField = (typeof KNOWN_FIELDS)[number];

/** Fields the log names in plain words; any other is shown as it is stored. */
export const isKnownField = (field: string): field is KnownField =>
  KNOWN_FIELDS.some((known) => known === field);

export type ChangeValue = string | number | boolean | null;

type ValueWords = {
  readonly nothing: string;
  readonly yes: string;
  readonly no: string;
  readonly number: (value: number) => string;
  /** A team member's name for an id, when the field holds one. */
  readonly memberName: (id: string) => string | undefined;
};

/** One value of a change, as people read it: names for people, yes or no, Latin digits. */
export const valueText = (field: string, value: ChangeValue, words: ValueWords): string => {
  if (value === null || value === '') return words.nothing;
  if (typeof value === 'boolean') return value ? words.yes : words.no;
  if (typeof value === 'number') return words.number(value);
  return field === 'assignedTo' ? (words.memberName(value) ?? value) : value;
};
