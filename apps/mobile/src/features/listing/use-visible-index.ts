import type { Photo } from '@uplink/contracts';
import { useCallback, useRef, useState } from 'react';
import type { FlatList, ListViewToken } from 'react-native';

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

/**
 * Puts a photo list on its first photo once it knows its size. In right-to-left iOS can open a paged
 * list somewhere else, on photos that are not drawn, when it reuses one that was closed before.
 */
export const useStartPosition = (start = 0) => {
  const ref = useRef<FlatList<Photo>>(null);
  const isPlaced = useRef(false);
  const onContentSizeChange = useCallback(() => {
    if (isPlaced.current) return;
    isPlaced.current = true;
    ref.current?.scrollToIndex({ index: start, animated: false });
  }, [start]);
  return { ref, onContentSizeChange };
};
