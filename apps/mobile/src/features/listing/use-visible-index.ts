import { useCallback, useState } from 'react';
import type { ListViewToken } from 'react-native';

/** Half a photo on screen makes it the current one. */
export const VIEWABILITY = { itemVisiblePercentThreshold: 50 } as const;

/**
 * The photo on screen, from what the list reports as visible rather than from the scroll offset,
 * which right-to-left lists do not report the same way on both platforms.
 */
export const useVisibleIndex = (start = 0) => {
  const [index, setIndex] = useState(start);
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { readonly viewableItems: readonly ListViewToken[] }) => {
      const first = viewableItems[0]?.index;
      if (first !== undefined) setIndex(first);
    },
    [],
  );
  return { index, onViewableItemsChanged };
};
