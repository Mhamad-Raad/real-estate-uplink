import { fireEvent, getConfig, render, screen, waitFor } from '@testing-library/react';
import { messages } from '@uplink/i18n/messages';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslatorProvider } from '@/lib/translator-provider';
import { useReportChanges } from '@/lib/use-report-changes';
import { Dialog, Sheet, useHoldSheet } from './overlay';

const show = (ui: ReactNode) =>
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <main>
        <h1>Areas</h1>
        {ui}
      </main>
    </TranslatorProvider>,
  );

const open = () => {
  const button = screen.getByRole('button', { name: 'Edit' });
  button.focus();
  fireEvent.click(button);
  return button;
};
const escape = () => {
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
};

const Page = ({
  kind: Overlay,
  isOpenerGone = false,
  hasChanges = false,
}: {
  readonly kind: typeof Dialog | typeof Sheet;
  readonly isOpenerGone?: boolean;
  readonly hasChanges?: boolean;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      {!(isOpen && isOpenerGone) && (
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
          }}
        >
          Edit
        </button>
      )}
      <Overlay
        open={isOpen}
        onOpenChange={setIsOpen}
        title="Editor"
        {...(hasChanges && { hasChanges })}
      >
        <input aria-label="Name" />
      </Overlay>
    </>
  );
};

describe.each([
  ['a dialog', Dialog],
  ['a sheet', Sheet],
])('closing %s opened from state', (_, kind) => {
  it('gives the keyboard back to what opened it', async () => {
    show(<Page kind={kind} />);
    const opener = open();
    escape();
    await waitFor(() => {
      expect(document.activeElement).toBe(opener);
    });
  });

  it('goes to the page heading when that is gone', async () => {
    show(<Page kind={kind} isOpenerGone />);
    open();
    escape();
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Areas' }));
    });
  });
});

const WithReturn = ({ isTargetGone }: { readonly isTargetGone: boolean }) => {
  const [isOpen, setIsOpen] = useState(true);
  const target = useRef<HTMLButtonElement>(null);
  return (
    <>
      {!isTargetGone && (
        <button ref={target} type="button">
          Change status
        </button>
      )}
      <Dialog
        open={isOpen}
        onOpenChange={setIsOpen}
        onReturnFocus={() => target.current?.focus()}
        title="Sure?"
      >
        <button type="button">Yes</button>
      </Dialog>
    </>
  );
};

describe('a dialog that says where the keyboard goes', () => {
  it.each([
    [false, 'button', 'Change status'],
    [true, 'heading', 'Areas'],
  ])('target gone: %s, goes to the %s', async (isTargetGone, role, name) => {
    show(<WithReturn isTargetGone={isTargetGone} />);
    escape();
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole(role, { name }));
    });
  });
});

describe('a sheet with unsaved changes', () => {
  const confirm = vi.fn<(question?: string) => boolean>();
  beforeEach(() => {
    vi.stubGlobal('confirm', confirm);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    confirm.mockReset();
  });

  it('asks before it closes, and stays open when the answer is no', () => {
    show(<Page kind={Sheet} hasChanges />);
    open();
    confirm.mockReturnValue(false);
    escape();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(confirm).toHaveBeenCalledWith('Leave without saving your changes?');
    expect(screen.getByRole('dialog')).toBeTruthy();
    confirm.mockReturnValue(true);
    escape();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has the browser ask on reload', () => {
    show(<Page kind={Sheet} hasChanges />);
    open();
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });

  it('asks nothing without changes', () => {
    show(<Page kind={Sheet} />);
    open();
    escape();
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

/**
 * As a browser runs it. The test tools would first finish everything that is still to come, which
 * hides a sheet that learns of its form a moment late.
 */
const asInBrowser = (run: () => Promise<void>) => getConfig().asyncWrapper(run);

const SavingForm = ({ save }: { readonly save: Promise<undefined> }) => {
  const [isSaving, setIsSaving] = useState(true);
  useEffect(() => {
    void save.then(() => {
      setIsSaving(false);
    });
  }, [save]);
  useHoldSheet(isSaving);
  return <input aria-label="Name" disabled={isSaving} />;
};

const TypingForm = ({ onChanged }: { readonly onChanged: (hasChanges: boolean) => void }) => {
  const [name, setName] = useState('');
  useReportChanges(name !== '', onChanged);
  return (
    <input
      aria-label="Name"
      value={name}
      onChange={(event) => {
        setName(event.target.value);
      }}
    />
  );
};
const TypingPage = () => {
  const [isOpen, setIsOpen] = useState(true);
  const [hasChanges, setHasChanges] = useState(false);
  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen} title="Editor" hasChanges={hasChanges}>
      <TypingForm onChanged={setHasChanges} />
    </Sheet>
  );
};

describe('a sheet and its form', () => {
  it('are free together when a save ends', async () => {
    const save = Promise.withResolvers<undefined>();
    show(
      <Sheet open onOpenChange={vi.fn()} title="Editor">
        <SavingForm save={save.promise} />
      </Sheet>,
    );
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close.getAttribute('aria-disabled')).toBe('true');
    const closeWhenFormIsOn = new Promise((resolve) => {
      new MutationObserver(() => {
        resolve(close.getAttribute('aria-disabled'));
      }).observe(screen.getByLabelText('Name'), { attributeFilter: ['disabled'] });
    });
    await asInBrowser(async () => {
      save.resolve(undefined);
      expect(await closeWhenFormIsOn).toBeNull();
    });
  });

  it('ask about typed text, however soon Escape follows', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    show(<TypingPage />);
    const field = screen.getByLabelText<HTMLInputElement>('Name');
    await asInBrowser(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        field,
        'Mine',
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByRole('dialog')).toBeTruthy();
    vi.unstubAllGlobals();
  });
});
