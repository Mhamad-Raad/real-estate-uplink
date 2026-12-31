import { useEffect, useRef } from 'react';
import type { PricePin } from './shapes';

type NewestTapOptions = {
  readonly pins: readonly PricePin[];
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string | undefined) => void;
};

/**
 * The map answers later, and by then the visitor may have done something else. Every tap counts up, and
 * so do new pins, a card opened or closed outside the map, and the map closing. An answer to an older
 * count is dropped.
 */
export const useNewestTap = ({ pins, selectedId, onSelect }: NewestTapOptions) => {
  const count = useRef(0);
  /** What the map chose last, to tell its own choice from one made outside it. */
  const chosen = useRef(selectedId);
  const drop = () => {
    count.current += 1;
  };
  useEffect(() => drop, [pins]);
  useEffect(() => {
    if (selectedId === chosen.current) return;
    chosen.current = selectedId;
    drop();
  }, [selectedId]);
  return {
    /** Starts a tap. The answer tells whether it is still the newest. */
    start: () => {
      drop();
      const mine = count.current;
      return () => count.current === mine;
    },
    select: (id: string | undefined) => {
      chosen.current = id;
      onSelect(id);
    },
  };
};
