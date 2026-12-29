'use client';

import { useOverview } from '@uplink/api-client';
import type { ActivityEntry, Overview, Page } from '@uplink/contracts';
import { ErrorState } from '@/ui';
import { DailyPanel } from './daily-panel';
import { LatestActivity } from './latest-activity';
import { StatTiles } from './stat-tiles';

type OverviewDashboardProps = {
  /** Loaded by the server render, so the first paint has the content. */
  readonly initialOverview?: Overview;
  readonly initialActivity?: Page<ActivityEntry>;
};

/** The numbers, the last 14 days and the latest activity. Each part loads and fails on its own. */
export const OverviewDashboard = ({
  initialOverview,
  initialActivity,
}: OverviewDashboardProps = {}) => {
  const overview = useOverview(initialOverview);
  return (
    <div className="flex flex-col gap-6">
      {overview.isError && overview.data === undefined ? (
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
      <LatestActivity initialPage={initialActivity} />
    </div>
  );
};
