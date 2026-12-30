import type { Photo } from '@uplink/contracts';

export const sameOrder = (a: readonly Photo[], b: readonly Photo[]) =>
  a.length === b.length && a.every((photo, index) => photo.id === b[index]?.id);

const idsOf = (photos: readonly Photo[]) => new Set(photos.map(({ id }) => id));

/**
 * The order made here, on a house whose photos were added or removed meanwhile: what is gone is
 * dropped, what arrived goes last. Undefined when the others were put in another order too.
 */
export const rebaseOrder = (
  order: readonly Photo[],
  before: readonly Photo[],
  now: readonly Photo[],
): Photo[] | undefined => {
  const nowIds = idsOf(now);
  const beforeIds = idsOf(before);
  const stayed = before.filter(({ id }) => nowIds.has(id));
  if (
    !sameOrder(
      stayed,
      now.filter(({ id }) => beforeIds.has(id)),
    )
  ) {
    return undefined;
  }
  return [
    ...order.filter(({ id }) => nowIds.has(id)),
    ...now.filter(({ id }) => !beforeIds.has(id)),
  ];
};
