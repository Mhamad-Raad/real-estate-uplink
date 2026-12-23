'use client';

import { useOverview } from '@uplink/api-client';
import { ErrorState } from '@/ui';
import { DailyPanel } from './daily-panel';
import { LatestActivity } from './latest-activity';
import { StatTiles } from './stat-tiles';

/** The numbers, the last 14 days and the latest activity. Each part loads and fails on its own. */
export const OverviewDashboard = () => {
  const overview = useOverview();
  return (
    <div className="flex flex-col gap-6">
      {overview.isError ? (
        <ErrorState
          onRetry={() => {
            void overview.refetch();
          }}
        />
      ) : (
        <div aria-busy={overview.isPending || undefined} className="flex flex-col gap-6">
          <StatTiles overview={overview.data} />
          <DailyPanel overview={overview.data} />
        </div>
      )}
      <LatestActivity />
    </div>
  );
};
