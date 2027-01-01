/** JSON with keys in one order and no undefined fields, so equal values print the same. */
export const canonical = (value: unknown) =>
  JSON.stringify(value, (_key, field: unknown) =>
    typeof field === 'object' && field !== null && !Array.isArray(field)
      ? Object.fromEntries(
          Object.entries(field)
            .filter(([, inner]) => inner !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : field,
  );

export const isSameValue = (a: unknown, b: unknown) => canonical(a) === canonical(b);
