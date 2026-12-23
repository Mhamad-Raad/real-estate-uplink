// Personal data is deleted on request and after 24 months (PLAN §10), and secrets must never be
// stored at all, but audit rows are never changed. So snapshots keep only that such a field was
// there, never its value. Names are compared without case, `_` or `-`, so `owner_phone`,
// `ownerPhone` and `OwnerPhone` are all caught.
const PRIVATE_NAMES = new Set([
  'notes',
  'internalnotes',
  'preferredtime',
  'rejectreason',
  'banreason',
  'installid',
  'ip',
  'ipaddress',
  'useragent',
  'backupcodes',
  'identifier',
]);
/**
 * Any field whose name holds one of these is private: `ownerPhone`, `contactEmail`, `fullName`,
 * `accessToken`, `totpSecret`, `privateKey`.
 */
const PRIVATE_PARTS = [
  'phone',
  'email',
  'whatsapp',
  'name',
  'password',
  'token',
  'secret',
  'apikey',
  'privatekey',
];
/** Translated labels hold no personal data: an area's name is not a person's. */
const PUBLIC_NAMES = new Set(['namei18n']);
/** Fields private only in some entities: a verification row's `value` is a one-time code. */
const PRIVATE_BY_ENTITY: Readonly<Record<string, ReadonlySet<string>>> = {
  staffVerification: new Set(['value']),
};

export const PRIVATE_VALUE = '[private]';

const normalize = (key: string) => key.toLowerCase().replaceAll(/[_-]/g, '');

const isPrivate = (key: string, entity: string | undefined) => {
  const name = normalize(key);
  if (PUBLIC_NAMES.has(name)) return false;
  return (
    PRIVATE_NAMES.has(name) ||
    PRIVATE_PARTS.some((part) => name.includes(part)) ||
    (entity !== undefined && (PRIVATE_BY_ENTITY[entity]?.has(name) ?? false))
  );
};

const maskValue = (value: unknown, entity: string | undefined): unknown => {
  if (Array.isArray(value)) return value.map((item) => maskValue(item, entity));
  if (typeof value !== 'object' || value === null || value instanceof Date) return value;
  return maskPrivateFields(value, entity);
};

/**
 * A copy of `value` with every private field, at any depth, replaced by `[private]`. `entity` is
 * the audited entity (`staffVerification`), for the fields only it treats as private.
 */
export const maskPrivateFields = (value: object, entity?: string): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(value).map(([key, field]) => [
      key,
      isPrivate(key, entity) && field !== null && field !== undefined
        ? PRIVATE_VALUE
        : maskValue(field, entity),
    ]),
  );
