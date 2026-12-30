'use client';

import { useRemoveMedia, useRetryMedia } from '@uplink/api-client';
import type { StaffMedia } from '@uplink/contracts';
import { formatNumber, isolate } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { focusBeside, focusRow, focusSection } from '@/lib/focus-near';
import { Button, toast } from '@/ui';
import type { UploadKind } from './file-check';
import { FileRow } from './file-row';
import { canTryAgain } from './upload-problem';
import type { UploadRow } from './upload-queue';
import type { Uploads } from './use-uploads';
import { useProblemWords } from './use-words';

/** A file picked on this page, until the house has it. */
const PickedRow = ({
  row,
  kind,
  uploads,
}: {
  readonly row: UploadRow;
  readonly kind: UploadKind;
  readonly uploads: Uploads;
}) => {
  const { t } = useTranslation();
  const problemWords = useProblemWords(kind);
  const { id, name, bytes, percent, state, problem } = row;
  const canRetry = problem !== undefined && canTryAgain(problem);
  return (
    <FileRow
      name={name}
      bytes={bytes}
      {...(state === 'sending' && { percent })}
      {...(canRetry && {
        onRetry: (control: Element) => {
          focusRow(control);
          uploads.retry(id);
        },
      })}
      close={{
        label: t(`dashboardUploads.rows.${state === 'failed' ? 'remove' : 'cancel'}`, {
          file: isolate(name),
        }),
        onClick: (control) => {
          focusBeside(control)();
          uploads.cancel(id);
        },
      }}
    >
      {problem !== undefined ? (
        <span className="text-danger">{problemWords(problem)}</span>
      ) : state === 'waiting' ? (
        t('dashboardUploads.rows.waiting')
      ) : (
        t('dashboardUploads.rows.sending', { percent: formatNumber(percent) })
      )}
    </FileRow>
  );
};

const StatusWords = ({ file }: { readonly file: StaffMedia }) => {
  const { t } = useTranslation();
  if (file.status === 'ready') return t('dashboardUploads.rows.replaced');
  if (file.status === 'uploading') return t('dashboardUploads.rows.unfinished');
  if (file.failure === null) return t('dashboardUploads.rows.processing');
  // The two about 360° rooms cannot happen here.
  const failure =
    file.failure === 'not_panorama' || file.failure === 'panorama_too_small'
      ? 'image_unreadable'
      : file.failure;
  return <span className="text-danger">{t(`dashboardUploads.failures.${failure}`)}</span>;
};

/** A file the house has, but does not show: not ready yet, failed, or replaced. */
const HouseFileRow = ({ file, name }: { readonly file: StaffMedia; readonly name: string }) => {
  const { t } = useTranslation();
  const remove = useRemoveMedia(file.listingId);
  const retry = useRetryMedia(file.listingId);
  return (
    <FileRow
      name={name}
      bytes={file.bytes}
      isBusy={retry.isPending}
      {...(file.failure === 'processing_failed' && {
        onRetry: () => {
          retry.mutate(file.id, {
            onError: () => toast.error(t('dashboardUploads.problems.failed')),
          });
        },
      })}
      close={{
        label: t('dashboardUploads.rows.remove', { file: isolate(name) }),
        onClick: (control) => {
          if (remove.isPending) return;
          const goBeside = focusBeside(control);
          const moveFocus = () => {
            // Only when it was lost with this row, not when the person went on meanwhile.
            const { activeElement } = document;
            if (activeElement === control || activeElement === document.body) goBeside();
          };
          // Not callbacks of `mutate`: those are dropped, as this row is gone by then.
          void remove
            .mutateAsync(file.id)
            .then(moveFocus, () => toast.error(t('dashboardUploads.removeProblems.failed')));
        },
      }}
    >
      <StatusWords file={file} />
    </FileRow>
  );
};

/**
 * Everything that is not in use on the house: sent from here, from elsewhere, being checked, failed,
 * and agreements a newer one replaced.
 */
export const FilesOnTheirWay = ({
  kind,
  files,
  uploads,
  replaced = [],
}: {
  readonly kind: UploadKind;
  readonly files: readonly StaffMedia[];
  readonly uploads: Uploads;
  readonly replaced?: readonly StaffMedia[];
}) => {
  const { t } = useTranslation();
  const picked = uploads.rows.filter(({ state }) => state !== 'sent');
  const pickedIds = new Set(picked.map(({ mediaId }) => mediaId));
  const unready = files.filter(
    (file) => file.kind === kind && file.status !== 'ready' && !pickedIds.has(file.id),
  );
  const onHouse = [...unready, ...replaced];
  const nameOf = (id: string) =>
    uploads.rows.find(({ mediaId }) => mediaId === id)?.name ?? t(`dashboardUploads.rows.${kind}`);
  const left = picked.filter(({ state }) => state === 'waiting' || state === 'sending').length;
  const failed = picked.filter(({ problem }) => problem !== undefined && canTryAgain(problem));
  const summary =
    left > 0
      ? t('dashboardUploads.rows.left', { files: formatNumber(left) })
      : uploads.rows.length > 0 && picked.length === 0
        ? t('dashboardUploads.rows.allSent')
        : '';
  return (
    <>
      <p role="status" className="sr-only">
        {summary}
      </p>
      {picked.length + onHouse.length > 0 && (
        <ul aria-label={t('dashboardUploads.rows.label')} className="flex flex-col gap-2">
          {picked.map((row) => (
            <PickedRow key={row.id} row={row} kind={kind} uploads={uploads} />
          ))}
          {onHouse.map((file) => (
            <HouseFileRow key={file.id} file={file} name={nameOf(file.id)} />
          ))}
        </ul>
      )}
      {failed.length > 1 && (
        <div>
          <Button
            variant="secondary"
            size="sm"
            onClick={({ currentTarget }) => {
              focusSection(currentTarget);
              uploads.retryAll();
            }}
          >
            {t('dashboardUploads.rows.retryAll')}
          </Button>
        </div>
      )}
    </>
  );
};
