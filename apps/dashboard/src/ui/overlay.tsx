'use client';

import { X } from 'lucide-react';
import { Dialog as Radix } from 'radix-ui';
import { createContext, type ReactNode, use, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { askToLeave, useLeaveGuard } from '@/lib/use-leave-guard';
import { useReportChanges } from '@/lib/use-report-changes';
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

const root = ({
  open,
  onOpenChange,
}: {
  readonly open?: OverlayProps['open'] | undefined;
  readonly onOpenChange?: OverlayProps['onOpenChange'] | undefined;
}) => ({
  ...(open !== undefined && { open }),
  ...(onOpenChange && { onOpenChange }),
});

const Header = ({
  title,
  description,
  isHeld = false,
}: Pick<OverlayProps, 'title' | 'description'> & {
  /** Closing does nothing for now. */
  readonly isHeld?: boolean;
}) => {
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
        aria-disabled={isHeld || undefined}
        className={cn(
          buttonStyles({ variant: 'ghost', size: 'icon' }),
          '-me-2 -mt-2 text-text-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-60',
        )}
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

const focusHeading = () => {
  const heading = document.querySelector<HTMLElement>('main h1');
  if (heading === null) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
};

type PanelProps = {
  /** The library gives the focus back to a trigger by itself, but knows no other opener. */
  readonly hasTrigger: boolean;
  readonly onReturnFocus?: (() => void) | undefined;
  readonly className: string;
  readonly children: ReactNode;
};

/** The window itself. On closing, the keyboard goes back to what opened it, or the page heading. */
const Panel = ({ hasTrigger, onReturnFocus, ...content }: PanelProps) => {
  const opener = useRef<Element>(null);
  const returnFocus = (event: Event) => {
    if (hasTrigger && !onReturnFocus) return;
    event.preventDefault();
    if (onReturnFocus) onReturnFocus();
    else if (opener.current instanceof HTMLElement) opener.current.focus({ preventScroll: true });
    // What opened the window may be gone, or switched off.
    if (document.activeElement === document.body) focusHeading();
  };
  return (
    <Radix.Content
      onOpenAutoFocus={() => {
        opener.current = document.activeElement;
      }}
      onCloseAutoFocus={returnFocus}
      {...content}
    />
  );
};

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
      <Panel
        hasTrigger={trigger !== undefined}
        onReturnFocus={onReturnFocus}
        className={cn(
          'fixed inset-0 z-50 m-auto flex h-fit max-h-[90dvh] w-[min(32rem,calc(100vw-2rem))] flex-col gap-5 overflow-y-auto',
          'rounded-sheet border border-(--glass-sheet-border) bg-(--glass-sheet-tint) p-6',
          'animate-pop-in motion-reduce:animate-none',
        )}
      >
        <Header title={title} {...(description !== undefined && { description })} />
        {children}
      </Panel>
    </Radix.Portal>
  </Radix.Root>
);

/** Tells the sheet around whether a save runs inside it. */
const SavingContext = createContext<(isSaving: boolean) => void>(() => undefined);

/** Keeps the sheet around open while `isSaving`, so the member sees how the save ended. */
export const useHoldSheet = (isSaving: boolean) => {
  useReportChanges(isSaving, use(SavingContext));
};

/**
 * `onOpenChange`, but closing does nothing while a save runs, and with unsaved changes it asks
 * first, as leaving the page does.
 */
const useAskBeforeClosing = (
  hasChanges: boolean,
  isSaving: boolean,
  onOpenChange: OverlayProps['onOpenChange'],
) => {
  useLeaveGuard(hasChanges);
  return (
    onOpenChange &&
    ((open: boolean) => {
      if (!open && isSaving) return;
      if (open || !hasChanges || askToLeave()) onOpenChange(open);
    })
  );
};

/** A panel that slides in from the start or end edge. */
export const Sheet = ({
  side = 'end',
  trigger,
  title,
  description,
  children,
  hasChanges = false,
  open,
  onOpenChange,
}: OverlayProps & {
  readonly side?: 'start' | 'end';
  /** Unsaved changes inside: closing the sheet or leaving the page asks first. */
  readonly hasChanges?: boolean;
}) => {
  const [isSaving, setIsSaving] = useState(false);
  const change = useAskBeforeClosing(hasChanges, isSaving, onOpenChange);
  return (
    <Radix.Root {...root({ open, onOpenChange: change })}>
      {trigger !== undefined && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
      <Radix.Portal>
        <Radix.Overlay className={backdrop} />
        <Panel
          hasTrigger={trigger !== undefined}
          className={cn(
            'fixed inset-y-0 z-50 flex w-[min(22rem,calc(100vw-3rem))] flex-col gap-5 overflow-y-auto border-line bg-bg-raised p-6',
            side === 'start'
              ? 'start-0 border-e animate-slide-from-start'
              : 'end-0 border-s animate-slide-from-end',
            'motion-reduce:animate-none',
          )}
        >
          <Header
            isHeld={isSaving}
            title={title}
            {...(description !== undefined && { description })}
          />
          <SavingContext value={setIsSaving}>{children}</SavingContext>
        </Panel>
      </Radix.Portal>
    </Radix.Root>
  );
};

export const OverlayClose = Radix.Close;
