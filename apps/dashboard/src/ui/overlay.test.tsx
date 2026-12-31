import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { messages } from '@uplink/i18n/messages';
import { type ReactNode, useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslatorProvider } from '@/lib/translator-provider';
import { Dialog, Sheet } from './overlay';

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
