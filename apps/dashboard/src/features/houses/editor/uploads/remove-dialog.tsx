'use client';

import { useRemoveMedia } from '@uplink/api-client';
import { mediaRuleCodes, MIN_PHOTOS_TO_PUBLISH } from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { refusedRuleOf } from '@/lib/write-error';
import { Button, Dialog } from '@/ui';

type RemoveDialogProps = {
  readonly file: { readonly id: string; readonly listingId: string };
  readonly title: string;
  readonly body: string;
  /** The words of the button that removes it. */
  readonly action: string;
  readonly onRemoved: () => void;
  readonly onReturnFocus: () => void;
  readonly onClose: () => void;
};

/** Asks before a file goes for good, and says why when it cannot go. */
export const RemoveDialog = ({
  file,
  title,
  body,
  action,
  onRemoved,
  onReturnFocus,
  onClose,
}: RemoveDialogProps) => {
  const { t } = useTranslation();
  const remove = useRemoveMedia(file.listingId);
  const isBelowMinimum = refusedRuleOf(remove.error, mediaRuleCodes) === 'photos_below_minimum';
  return (
    <Dialog
      open
      onReturnFocus={onReturnFocus}
      onOpenChange={(isOpen) => {
        if (!isOpen && !remove.isPending) onClose();
      }}
      title={title}
      description={body}
    >
      {remove.isError && (
        <p role="alert" className="text-body text-danger">
          {isBelowMinimum
            ? t('dashboardUploads.removeProblems.photos_below_minimum', {
                photos: formatNumber(MIN_PHOTOS_TO_PUBLISH),
              })
            : t('dashboardUploads.removeProblems.failed')}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="ghost" disabled={remove.isPending} onClick={onClose}>
          {t('actions.cancel')}
        </Button>
        <Button
          variant="danger"
          isLoading={remove.isPending}
          onClick={() => {
            // Not callbacks of `mutate`: those are dropped, as what opened this is gone by then.
            void remove.mutateAsync(file.id).then(onRemoved, () => undefined);
          }}
        >
          {action}
        </Button>
      </div>
    </Dialog>
  );
};
