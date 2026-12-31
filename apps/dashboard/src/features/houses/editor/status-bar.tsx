'use client';

import { isUplinkApiError, useChangeListingStatus } from '@uplink/api-client';
import {
  type ListingStatus,
  MIN_PHOTOS_TO_PUBLISH,
  nextListingStatuses,
  type PublishProblem,
  publishProblems,
  type StaffListing,
} from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { ChevronDown } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCan, useStaffRole } from '@/lib/staff-role';
import { Button, Dialog, Menu, MenuItem, Skeleton, toast } from '@/ui';
import { HouseByCode } from '../shared/house-by-code';
import { StatusBadge } from '../shared/status-badge';
import { missingFrom } from './status-problems';
import { roleMayMoveTo } from './status-steps';
import { PhotosBeingChecked } from './uploads/photos-being-checked';
import { useShownHouse } from './use-shown-house';

const ProblemList = ({ problems }: { readonly problems: readonly PublishProblem[] }) => {
  const { t } = useTranslation();
  return (
    <ul className="list-disc ps-5 text-body text-text-2">
      {problems.map((problem) => (
        <li key={problem}>
          {t(`dashboardHouses.publishProblems.${problem}`, {
            photos: formatNumber(MIN_PHOTOS_TO_PUBLISH),
          })}
        </li>
      ))}
    </ul>
  );
};

/** Opens the confirm step, sends the change, and reads the house again when someone changed it first. */
const useStatusChange = (listing: StaffListing, onConflict: () => void) => {
  const { t } = useTranslation();
  const change = useChangeListingStatus(listing.id);
  const [target, setTarget] = useState<ListingStatus | null>(null);
  const confirm = () => {
    if (target === null) return;
    change.mutate(
      { version: listing.version, status: target },
      {
        onSuccess: () => {
          toast.success(
            t('dashboardHouses.statusBar.changed', {
              status: t(`dashboardHouses.status.${target}`),
            }),
          );
          setTarget(null);
        },
        onError: (error) => {
          if (isUplinkApiError(error) && error.code === 'VERSION_CONFLICT') onConflict();
        },
      },
    );
  };
  const open = (status: ListingStatus | null) => {
    change.reset();
    setTarget(status);
  };
  return { target, open, confirm, isPending: change.isPending, error: change.error };
};

const ChangeError = ({ error }: { readonly error: unknown }) => {
  const { t } = useTranslation();
  if (error === null) return null;
  const missing = missingFrom(error);
  const code = isUplinkApiError(error) ? error.code : undefined;
  const words =
    code === 'VERSION_CONFLICT'
      ? t('dashboardHouses.statusBar.conflict')
      : code === 'LISTING_STATUS_INVALID'
        ? t(
            missing.length > 0
              ? 'dashboardHouses.statusBar.notReady'
              : 'dashboardHouses.statusBar.invalid',
          )
        : t(`dashboardHouses.save.${code === 'FORBIDDEN' ? 'forbidden' : 'failed'}`);
  return (
    <div role="alert" className="flex flex-col gap-2 text-danger">
      <p className="text-body">{words}</p>
      {missing.length > 0 && <ProblemList problems={missing} />}
    </div>
  );
};

const LoadedStatus = ({ id }: { readonly id: string }) => {
  const { house, isTaken } = useShownHouse(id);
  if (isTaken) return null;
  if (!house.data) return <Skeleton className="h-11 w-48" />;
  return (
    <StatusControls
      listing={house.data}
      isReading={house.isFetching}
      onConflict={() => {
        void house.refetch();
      }}
    />
  );
};

const StatusControls = ({
  listing,
  isReading,
  onConflict,
}: {
  readonly listing: StaffListing;
  /** The house is being read again: a change now would send the old version. */
  readonly isReading: boolean;
  readonly onConflict: () => void;
}) => {
  const { t } = useTranslation();
  const { role } = useStaffRole();
  const isEditor = useCan('editHouses');
  const possible = isEditor ? nextListingStatuses(listing) : [];
  const next = possible.filter((status) => roleMayMoveTo(role, status));
  const problems = publishProblems(listing);
  const blocked = (status: ListingStatus) => status === 'published' && problems.length > 0;
  const changeButton = useRef<HTMLButtonElement>(null);
  const { target, open, confirm, isPending, error } = useStatusChange(listing, onConflict);
  const statusWord = (status: ListingStatus) => t(`dashboardHouses.status.${status}`);
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-caption text-text-3">{t('dashboardHouses.statusBar.label')}</span>
        <StatusBadge status={listing.status} />
        {next.length === 0 && isEditor && (
          <span className="text-caption text-text-3">
            {t(`dashboardHouses.statusBar.${possible.length === 0 ? 'noSteps' : 'managerNext'}`)}
          </span>
        )}
        {next.length > 0 && (
          <Menu
            trigger={
              <Button ref={changeButton} variant="secondary" size="sm">
                {t('dashboardHouses.statusBar.change')}
                <ChevronDown aria-hidden className="size-4" />
              </Button>
            }
          >
            {next.map((status) => (
              <MenuItem
                key={status}
                disabled={blocked(status)}
                onSelect={() => {
                  open(status);
                }}
              >
                {t('dashboardHouses.statusBar.changeTo', { status: statusWord(status) })}
              </MenuItem>
            ))}
          </Menu>
        )}
      </div>
      {possible.some(blocked) && (
        <div className="flex flex-col items-end gap-1 text-end">
          <p className="text-caption text-warning">{t('dashboardHouses.statusBar.notReady')}</p>
          <ProblemList problems={problems} />
          {problems.includes('photos') && <PhotosBeingChecked listing={listing} />}
        </div>
      )}
      <Dialog
        open={target !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen && !isPending) open(null);
        }}
        // The menu item that opened it is gone.
        onReturnFocus={() => changeButton.current?.focus()}
        title={t('dashboardHouses.statusBar.confirmTitle', {
          status: target === null ? '' : statusWord(target),
        })}
        description={t('dashboardHouses.statusBar.confirmBody')}
      >
        <ChangeError error={error} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            variant="ghost"
            disabled={isPending}
            onClick={() => {
              open(null);
            }}
          >
            {t('actions.cancel')}
          </Button>
          <Button isLoading={isPending || isReading} onClick={confirm}>
            {t('dashboardHouses.statusBar.confirm')}
          </Button>
        </div>
      </Dialog>
    </div>
  );
};

/** The house's status and the next steps the status machine allows, at the top of every tab. */
export const EditorStatus = ({ code }: { readonly code: string }) => (
  <HouseByCode
    code={code}
    loading={<Skeleton className="h-11 w-48" />}
    notFound={null}
    error={() => null}
  >
    {(id) => <LoadedStatus id={id} />}
  </HouseByCode>
);
