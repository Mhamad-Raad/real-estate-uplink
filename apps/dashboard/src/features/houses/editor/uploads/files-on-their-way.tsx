'use client';

import { useRemoveMedia, useRetryMedia } from '@uplink/api-client';
import type { StaffMedia } from '@uplink/contracts';
import { formatNumber, isolate } from '@uplink/i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusBeside, focusRow, focusSection, type RowFocus, rowFocus } from '@/lib/focus-near';
import { Button, toast } from '@/ui';
import type { UploadKind } from './file-check';
import { FileRow } from './file-row';
import { RemoveDialog } from './remove-dialog';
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

/** What goes when this file is removed; undefined for a failed one, which nobody can use. */
const useRemoveWarning = ({ status }: StaffMedia) => {
  const { t } = useTranslation();
  switch (status) {
    case 'ready':
      return t('dashboardUploads.rows.removeReplaced');
    case 'uploading':
      return t('dashboardUploads.rows.removeUnfinished');
    case 'processing':
      return t('dashboardUploads.rows.removeChecking');
    case 'failed':
      return undefined;
  }
};

/** What is asked before a file goes, as it was when asked: the file may change meanwhile. */
type Question = {
  readonly file: StaffMedia;
  readonly name: string;
  readonly body: string;
  readonly focus: RowFocus;
};

type HouseFileRowProps = {
  readonly file: StaffMedia;
  readonly name: string;
  readonly onAsk: (question: Question) => void;
};

/** Removes a failed file at once, and asks first for any other. */
const useRemoval = ({ file, name, onAsk }: HouseFileRowProps) => {
  const { t } = useTranslation();
  const remove = useRemoveMedia(file.listingId);
  const warning = useRemoveWarning(file);
  const removeAtOnce = (control: Element) => {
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
  };
  return (control: HTMLElement) => {
    if (warning === undefined) removeAtOnce(control);
    else onAsk({ file, name, body: warning, focus: rowFocus(control) });
  };
};

/** A file the house has, but does not show: not ready yet, failed, or replaced. */
const HouseFileRow = (props: HouseFileRowProps) => {
  const { t } = useTranslation();
  const { file, name } = props;
  const retry = useRetryMedia(file.listingId);
  const startRemoval = useRemoval(props);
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
        onClick: startRemoval,
      }}
    >
      <StatusWords file={file} />
    </FileRow>
  );
};

const RemoveQuestion = ({
  question: { file, name, body, focus },
  onClose,
}: {
  readonly question: Question;
  readonly onClose: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <RemoveDialog
      file={file}
      title={t('dashboardUploads.rows.removeTitle', { file: isolate(name) })}
      body={body}
      action={t('dashboardUploads.rows.removeConfirm')}
      onRemoved={() => {
        focus.markRemoved();
        onClose();
      }}
      onReturnFocus={focus.restore}
      onClose={onClose}
    />
  );
};

/** What a screen reader hears when it changes: files left, files that failed, or all done. */
const useSummary = (rows: readonly UploadRow[], onHouse: readonly StaffMedia[]) => {
  const { t } = useTranslation();
  const count = (...states: UploadRow['state'][]) =>
    rows.filter(({ state }) => states.includes(state)).length;
  const left = count('waiting', 'sending');
  const failed = count('failed') + onHouse.filter(({ status }) => status === 'failed').length;
  const words = [];
  if (left > 0) words.push(t('dashboardUploads.rows.left', { files: formatNumber(left) }));
  if (failed > 0) words.push(t('dashboardUploads.rows.failed', { files: formatNumber(failed) }));
  if (rows.length > 0 && left + count('failed') === 0) {
    words.push(t('dashboardUploads.rows.allSent'));
  }
  return words.join('. ');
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
  // Held here and not in the row, which goes when its file is ready.
  const [question, setQuestion] = useState<Question>();
  const picked = uploads.rows.filter(({ state }) => state !== 'sent');
  const pickedIds = new Set(picked.map(({ mediaId }) => mediaId));
  const unready = files.filter(
    (file) => file.kind === kind && file.status !== 'ready' && !pickedIds.has(file.id),
  );
  const onHouse = [...unready, ...replaced];
  const nameOf = (id: string) =>
    uploads.rows.find(({ mediaId }) => mediaId === id)?.name ?? t(`dashboardUploads.rows.${kind}`);
  const failed = picked.filter(({ problem }) => problem !== undefined && canTryAgain(problem));
  const summary = useSummary(uploads.rows, unready);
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
            <HouseFileRow key={file.id} file={file} name={nameOf(file.id)} onAsk={setQuestion} />
          ))}
        </ul>
      )}
      {question !== undefined && (
        <RemoveQuestion
          question={question}
          onClose={() => {
            setQuestion(undefined);
          }}
        />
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
