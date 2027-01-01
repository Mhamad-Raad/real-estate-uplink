'use client';

import type { TourImport } from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { focusSection } from '@/lib/focus-near';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { Button } from '@/ui';
import { CancelImport } from './cancel-dialog';
import { FolderPicker } from './folder-picker';
import { RoomRow } from './room-row';
import { type ImportSummary, summaryOf } from './room-view';
import type { ImportWork } from './use-import-work';

const Progress = ({
  summary: { hasAll, ready, arrived, percent, shown },
}: {
  readonly summary: ImportSummary;
}) => {
  const { t } = useTranslation();
  const done = formatNumber(hasAll ? ready : arrived);
  const words = { done, rooms: formatNumber(shown.length) };
  return (
    <div className="flex flex-col gap-2">
      <p role="status" className="text-body-strong">
        {t(hasAll ? 'dashboardTourImport.ready' : 'dashboardTourImport.sent', words)}
      </p>
      <div
        role="progressbar"
        aria-label={t(hasAll ? 'dashboardTourImport.preparing' : 'dashboardTourImport.progress')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 overflow-hidden rounded-pill bg-line"
      >
        <div className="h-full rounded-pill bg-accent" style={{ width: `${String(percent)}%` }} />
      </div>
    </div>
  );
};

/** What the person does now: wait, keep the page open, or pick the folder. */
const useAdvice = ({ hasAll, isSending, needsFolder }: ImportSummary) => {
  const { t } = useTranslation();
  if (isSending) return t('dashboardTourImport.keepOpen');
  if (needsFolder) return t('dashboardTourImport.stopped');
  return hasAll ? t('dashboardTourImport.canLeave') : undefined;
};

/** Rooms with a problem, also while others go up. Always there, so that a first one is read out. */
const Trouble = ({ rooms }: { readonly rooms: number }) => {
  const { t } = useTranslation();
  return (
    <p role="status" className={rooms > 0 ? 'text-body text-danger' : 'sr-only'}>
      {rooms > 0 && t('dashboardTourImport.trouble', { rooms: formatNumber(rooms) })}
    </p>
  );
};

/** An import under way, sent from here, from elsewhere, or left unfinished. */
export const RunningImport = ({
  running,
  work,
}: {
  readonly running: TourImport;
  readonly work: ImportWork;
}) => {
  const { t } = useTranslation();
  const summary = summaryOf(running, work.rooms, work.readAt);
  const advice = useAdvice(summary);
  useLeaveGuard(summary.isSending, t('dashboardTourImport.leave'));
  const isStopped = summary.shown.filter(({ view }) => view.kind === 'stopped');
  // Rooms the API could not use can only be sent again from the folder.
  const needsFolder = summary.needsFolder || (summary.troubled > 0 && !work.hasFolder);
  const hasUnreadable = isStopped.some(
    ({ view }) => view.kind === 'stopped' && view.problem === 'unreadable',
  );
  return (
    <>
      <Progress summary={summary} />
      {advice !== undefined && <p className="text-body text-text-2">{advice}</p>}
      <Trouble rooms={summary.troubled} />
      {((needsFolder && !summary.isSending) || hasUnreadable || work.problem !== undefined) && (
        <FolderPicker work={work} isSame />
      )}
      <ul aria-label={t('dashboardTourImport.rooms')} className="grid gap-2 lg:grid-cols-2">
        {summary.shown.map((shown) => (
          <RoomRow key={shown.room.id} shown={shown} work={work} />
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        {isStopped.length > 1 && (
          <Button
            variant="secondary"
            onClick={({ currentTarget }) => {
              focusSection(currentTarget);
              work.sendAllAgain();
            }}
          >
            {t('dashboardTourImport.retryAll')}
          </Button>
        )}
        <CancelImport running={running} />
      </div>
    </>
  );
};
