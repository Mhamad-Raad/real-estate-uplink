// Personal data is deleted on request and after 24 months (PLAN §10), and secrets must never be
// stored at all, but audit rows are never changed. So snapshots keep only that such a field was
// there, never its value. Names are compared without case, `_` or `-`, so `owner_phone`,
// `ownerPhone` and `OwnerPhone` are all caught.
const PRIVATE_NAMES = new Set([
  'name',
  'ownername',
  'phone',
  'ownerphone',
  'email',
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
]);
/** Any field whose name holds one of these is a secret: `password`, `accessToken`, `totpSecret`. */
const SECRET_PARTS = ['password', 'token', 'secret', 'apikey'];

export const PRIVATE_VALUE = '[private]';

const isPrivate = (key: string) => {
  const name = key.toLowerCase().replaceAll(/[_-]/g, '');
  return PRIVATE_NAMES.has(name) || SECRET_PARTS.some((part) => name.includes(part));
};

const maskValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(maskValue);
  if (typeof value !== 'object' || value === null || value instanceof Date) return value;
  return maskPrivateFields(value);
};

/** A copy of `value` with every private field, at any depth, replaced by `[private]`. */
export const maskPrivateFields = (value: object): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(value).map(([key, field]) => [
      key,
      isPrivate(key) && field !== null && field !== undefined ? PRIVATE_VALUE : maskValue(field),
    ]),
  );
