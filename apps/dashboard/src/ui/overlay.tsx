'use client';

import { X } from 'lucide-react';
import { Dialog as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { buttonStyles } from './button-styles';
import { cn } from './cn';

type OverlayProps = {
  readonly trigger?: ReactNode;
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly title: string;
  readonly description?: string;
  readonly children: ReactNode;
};

const root = ({ open, onOpenChange }: Pick<OverlayProps, 'open' | 'onOpenChange'>) => ({
  ...(open !== undefined && { open }),
  ...(onOpenChange && { onOpenChange }),
});

const Header = ({ title, description }: Pick<OverlayProps, 'title' | 'description'>) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-1">
        <Radix.Title className="text-title-2">{title}</Radix.Title>
        {description !== undefined && (
          <Radix.Description className="text-body text-text-3">{description}</Radix.Description>
        )}
      </div>
      <Radix.Close
        className={cn(buttonStyles({ variant: 'ghost', size: 'icon' }), '-me-2 -mt-2 text-text-2')}
      >
        <X aria-hidden className="size-5" />
        <span className="sr-only">{t('actions.close')}</span>
      </Radix.Close>
    </div>
  );
};

// With Reduce Transparency the scrim drops its blur, as the glass tokens do.
const backdrop = [
  'fixed inset-0 z-40 bg-scrim backdrop-blur-sm animate-fade-in motion-reduce:animate-none',
  '[@media(prefers-reduced-transparency:reduce)]:bg-bg/90 [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none',
].join(' ');

/** A centered window for a short task or a question. */
export const Dialog = ({
  trigger,
  title,
  description,
  children,
  onReturnFocus,
  ...state
}: OverlayProps & {
  /** Puts the focus somewhere after closing, when what opened the window may be gone. */
  readonly onReturnFocus?: () => void;
}) => (
  <Radix.Root {...root(state)}>
    {trigger !== undefined && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
    <Radix.Portal>
      <Radix.Overlay className={backdrop} />
      <Radix.Content
        {...(onReturnFocus && {
          onCloseAutoFocus: (event: Event) => {
            event.preventDefault();
            onReturnFocus();
          },
        })}
        className={cn(
          'fixed inset-0 z-50 m-auto flex h-fit max-h-[90dvh] w-[min(32rem,calc(100vw-2rem))] flex-col gap-5 overflow-y-auto',
          'rounded-sheet border border-(--glass-sheet-border) bg-(--glass-sheet-tint) p-6',
          'animate-pop-in motion-reduce:animate-none',
        )}
      >
        <Header title={title} {...(description !== undefined && { description })} />
        {children}
      </Radix.Content>
    </Radix.Portal>
  </Radix.Root>
);

/** A panel that slides in from the start or end edge. */
export const Sheet = ({
  side = 'end',
  trigger,
  title,
  description,
  children,
  ...state
}: OverlayProps & { readonly side?: 'start' | 'end' }) => (
  <Radix.Root {...root(state)}>
    {trigger !== undefined && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
    <Radix.Portal>
      <Radix.Overlay className={backdrop} />
      <Radix.Content
        className={cn(
          'fixed inset-y-0 z-50 flex w-[min(22rem,calc(100vw-3rem))] flex-col gap-5 overflow-y-auto border-line bg-bg-raised p-6',
          side === 'start'
            ? 'start-0 border-e animate-slide-from-start'
            : 'end-0 border-s animate-slide-from-end',
          'motion-reduce:animate-none',
        )}
      >
        <Header title={title} {...(description !== undefined && { description })} />
        {children}
      </Radix.Content>
    </Radix.Portal>
  </Radix.Root>
);

export const OverlayClose = Radix.Close;
