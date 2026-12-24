'use client';

import type { Tour } from '@uplink/contracts';
import { Eye, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { Dialog } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { buttonStyles, cn, Skeleton } from '@/ui';

const TourPreview = dynamic(() => import('./tour-preview').then((module) => module.TourPreview), {
  ssr: false,
  loading: () => <Skeleton className="flex-1 rounded-card" />,
});

/** A large window with the tour as customers see it. Its code loads only when it opens. */
export const PreviewDialog = ({ tour }: { readonly tour: Tour }) => {
  const { t } = useTranslation();
  return (
    <Dialog.Root>
      <Dialog.Trigger className={buttonStyles({ variant: 'secondary' })}>
        <Eye aria-hidden className="size-4" />
        {t('dashboardTours.preview')}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-scrim backdrop-blur-sm motion-reduce:animate-none [@media(prefers-reduced-transparency:reduce)]:bg-bg/90 [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-2 z-50 flex flex-col gap-4 rounded-sheet border border-line bg-bg-raised p-4 animate-pop-in motion-reduce:animate-none lg:inset-8 lg:p-6"
        >
          <div className="flex items-center justify-between gap-4">
            <Dialog.Title className="text-title-2">{t('dashboardTours.previewTitle')}</Dialog.Title>
            <Dialog.Close
              className={cn(buttonStyles({ variant: 'ghost', size: 'icon' }), 'text-text-2')}
            >
              <X aria-hidden className="size-5" />
              <span className="sr-only">{t('actions.close')}</span>
            </Dialog.Close>
          </div>
          <TourPreview tour={tour} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
