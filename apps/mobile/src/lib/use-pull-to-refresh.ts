import { useState } from 'react';

/**
 * What a `RefreshControl` needs. Its loader shows only while a pull is answered: the app also
 * refreshes on its own when it comes back to the front, and a list must not move for that.
 */
export const usePullToRefresh = (refetch: () => Promise<unknown>) => {
  const [refreshing, setRefreshing] = useState(false);
  return {
    refreshing,
    onRefresh: () => {
      setRefreshing(true);
      void refetch().finally(() => {
        setRefreshing(false);
      });
    },
  };
};
