'use client';

import { isRefusedByApi, useRefreshListingOnNews, useTourImport } from '@uplink/api-client';
import type { StaffListing, StaffTour, TourImport } from '@uplink/contracts';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Skeleton, toast } from '@/ui';
import { FolderPicker } from './folder-picker';
import { RunningImport } from './running-import';
import { type ImportWork, useImportWork } from './use-import-work';

export type ImportPanelProps = {
  readonly listing: StaffListing;
  /** The tour the house has now; null when this is its first. */
  readonly tour: Pick<StaffTour, 'status'> | null;
};

/** Says so when the import that was seen running here is done. */
const useFinishedNote = (status: string | undefined) => {
  const { t } = useTranslation();
  const before = useRef(status);
  useEffect(() => {
    if (before.current === 'running' && status === 'finished') {
      toast.success(t('dashboardTourImport.finished'));
    }
    before.current = status;
  }, [status, t]);
};

/**
 * The button that picked the folder goes when the import begins. The keyboard's place, lost with it,
 * moves to the heading above; a person who went on meanwhile is left alone.
 */
const useKeptPlace = (section: RefObject<HTMLElement | null>, status: string | undefined) => {
  const before = useRef(status);
  useEffect(() => {
    const hasBegun = before.current !== undefined && before.current !== 'running';
    before.current = status;
    if (!hasBegun || status !== 'running' || document.activeElement !== document.body) return;
    const heading = section.current?.querySelector('h2');
    if (heading === null || heading === undefined) return;
    heading.tabIndex = -1;
    heading.focus();
  }, [section, status]);
};

const Heading = ({
  tour,
  isOpen,
  onToggle,
}: {
  readonly tour: ImportPanelProps['tour'];
  readonly isOpen: boolean;
  /** Undefined while the panel cannot be closed. */
  readonly onToggle: (() => void) | undefined;
}) => {
  const { t } = useTranslation();
  if (tour === null) return <h2 className="text-title-3">{t('dashboardTourImport.add')}</h2>;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-title-3">{t('dashboardTourImport.replace')}</h2>
        {onToggle !== undefined && (
          <Button variant="secondary" size="sm" aria-expanded={isOpen} onClick={onToggle}>
            {t('dashboardTourImport.open')}
          </Button>
        )}
      </div>
      {isOpen && (
        <p className="text-body text-text-2">
          {tour.status === 'published' && (
            <strong className="text-body-strong text-text">
              {t('dashboardTourImport.customersKeep')}{' '}
            </strong>
          )}
          {t('dashboardTourImport.replaceHint')}
        </p>
      )}
    </>
  );
};

/** Before an import: what to pick, or why nothing can be picked. */
const StartImport = ({
  listing,
  last,
  work,
}: {
  readonly listing: StaffListing;
  readonly last: TourImport | null;
  readonly work: ImportWork;
}) => {
  const { t } = useTranslation();
  if (listing.status === 'archived') {
    return <p className="text-body text-text-2">{t('dashboardTourImport.archived')}</p>;
  }
  return (
    <>
      {last?.status === 'expired' && (
        <p role="note" className="rounded-input bg-warning/12 p-4 text-body text-text">
          {t('dashboardTourImport.expired')}
        </p>
      )}
      <p className="text-body text-text-2">{t('dashboardTourImport.hint')}</p>
      <FolderPicker work={work} />
    </>
  );
};

const NotLoaded = ({ onRetry }: { readonly onRetry: () => void }) => {
  const { t } = useTranslation();
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 text-body text-text">
      <span>{t('states.errorTitle')}</span>
      <Button variant="secondary" onClick={onRetry}>
        {t('actions.retry')}
      </Button>
    </div>
  );
};

/**
 * Adding a tour from its output folder (issue #101). Where there is a tour already, a newer folder
 * is rare, so that part opens with a button; an import under way always shows.
 */
export const ImportPanel = ({ listing, tour }: ImportPanelProps) => {
  const { t } = useTranslation();
  const tourImport = useTourImport(listing.id);
  const work = useImportWork(listing.id, tourImport);
  const [isAsked, setIsAsked] = useState(false);
  const { data } = tourImport;
  const section = useRef<HTMLElement>(null);
  useFinishedNote(data?.status);
  useKeptPlace(section, data === null ? 'none' : data?.status);
  // The house may have been taken from this photographer; reading it again tells.
  useRefreshListingOnNews(listing.id, isRefusedByApi(tourImport.error) ? 'refused' : '');
  const isRunning = data?.status === 'running';
  // Its tour is being read; it takes this panel's place in a moment.
  const isDraftComing = tour === null && data?.status === 'finished';
  const isBusy = isRunning || work.isReading;
  const isOpen = tour === null || isBusy || isAsked;
  return (
    <section
      ref={section}
      className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5"
    >
      <Heading
        tour={tour}
        isOpen={isOpen}
        onToggle={
          isBusy
            ? undefined
            : () => {
                setIsAsked(!isAsked);
              }
        }
      />
      {data === undefined && tourImport.isError && (
        <NotLoaded onRetry={() => void tourImport.refetch()} />
      )}
      {data === undefined && !tourImport.isError && tour === null && (
        <Skeleton className="h-20 w-full rounded-input" />
      )}
      {isRunning && <RunningImport running={data} work={work} />}
      {isDraftComing && (
        <p className="text-body text-text-2">{t('dashboardTourImport.finished')}</p>
      )}
      {data !== undefined && !isRunning && !isDraftComing && isOpen && (
        <StartImport listing={listing} last={data} work={work} />
      )}
    </section>
  );
};
