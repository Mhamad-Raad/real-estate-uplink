type Parts = Readonly<Record<string, object>>;

type Intersection<Union> = (Union extends unknown ? (part: Union) => void : never) extends (
  part: infer Both,
) => void
  ? Both
  : never;

/** Every namespace of every part, as one object. */
export type Composed<P extends Parts> = {
  readonly [K in keyof Intersection<P[keyof P]>]: Intersection<P[keyof P]>[K];
};

/**
 * Puts the feature files of one language together. Two files with the same namespace would
 * silently replace each other's words, so that stops the app at once instead.
 */
export const composeMessages = <P extends Parts>(parts: P): Composed<P> => {
  const composed: Record<string, unknown> = {};
  const owner = new Map<string, string>();
  for (const [part, namespaces] of Object.entries(parts)) {
    for (const [namespace, words] of Object.entries(namespaces)) {
      const first = owner.get(namespace);
      if (first !== undefined) {
        throw new Error(`The "${namespace}" words are in both "${first}" and "${part}".`);
      }
      owner.set(namespace, part);
      composed[namespace] = words;
    }
  }
  return composed as Composed<P>;
};
