'use client';

import { useCancelTourImport } from '@uplink/api-client';
import type { TourImport } from '@uplink/contracts';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type RowFocus, rowFocus } from '@/lib/focus-near';
import { Button, Dialog, toast } from '@/ui';

/** The button that stops an import, after asking: what was sent is deleted. */
export const CancelImport = ({ running }: { readonly running: TourImport }) => {
  const { t } = useTranslation();
  const [isAsking, setIsAsking] = useState(false);
  const focus = useRef<RowFocus>(undefined);
  const cancel = useCancelTourImport(running.listingId);
  const close = () => {
    if (!cancel.isPending) setIsAsking(false);
  };
  const stop = async () => {
    try {
      await cancel.mutateAsync(running.id);
    } catch {
      return;
    }
    toast.success(t('dashboardTourImport.cancelled'));
  };
  return (
    <>
      <Button
        variant="ghost"
        onClick={({ currentTarget }) => {
          focus.current = rowFocus(currentTarget);
          cancel.reset();
          setIsAsking(true);
        }}
      >
        {t('dashboardTourImport.cancel')}
      </Button>
      {isAsking && (
        <Dialog
          open
          // The button goes with the import; the heading above it is then the place to be.
          onReturnFocus={() => focus.current?.restore()}
          onOpenChange={(isOpen) => {
            if (!isOpen) close();
          }}
          title={t('dashboardTourImport.cancelTitle')}
          description={t('dashboardTourImport.cancelBody')}
        >
          {cancel.isError && (
            <p role="alert" className="text-body text-danger">
              {t('dashboardTourImport.cancelFailed')}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="ghost" disabled={cancel.isPending} onClick={close}>
              {t('dashboardTourImport.keepOn')}
            </Button>
            <Button variant="danger" isLoading={cancel.isPending} onClick={() => void stop()}>
              {t('dashboardTourImport.cancelConfirm')}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
};
