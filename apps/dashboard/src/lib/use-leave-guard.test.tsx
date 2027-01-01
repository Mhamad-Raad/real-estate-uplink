import { renderHook } from '@testing-library/react';
import { messages } from '@uplink/i18n/messages';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchHistory } from './history-guard';
import { TranslatorProvider } from './translator-provider';
import { useLeaveGuard } from './use-leave-guard';

// As in the app: before the router's listener, which each test adds below.
watchHistory();

const wrapper = ({ children }: { readonly children: ReactNode }) => (
  <TranslatorProvider locale="en" words={messages.en}>
    {children}
  </TranslatorProvider>
);

const guard = (hasChanges: boolean) =>
  renderHook(
    (props: { readonly hasChanges: boolean }) => {
      useLeaveGuard(props.hasChanges);
    },
    { wrapper, initialProps: { hasChanges } },
  );

/** Stands in for the router, which listens on the window and draws the page it moved to. */
const router = vi.fn();
const confirm = vi.fn<(question?: string) => boolean>();

/**
 * jsdom moves through its history a moment later, as browsers do, and the guard may move again after
 * that. Several short waits, as one long one can end before those steps on a busy machine.
 */
const settle = async () => {
  for (let turn = 0; turn < 5; turn++) await new Promise((resolve) => setTimeout(resolve, 10));
};
const move = async (steps: number) => {
  window.history.go(steps);
  await settle();
};
const goBack = () => move(-1);

const clickLink = (href: string) => {
  const link = document.createElement('a');
  link.href = href;
  document.body.append(link);
  const click = new MouseEvent('click', { bubbles: true, cancelable: true });
  // Read before jsdom would follow the link, which it cannot.
  let wasStopped = true;
  link.addEventListener('click', (event) => {
    wasStopped = false;
    event.preventDefault();
  });
  link.dispatchEvent(click);
  link.remove();
  return wasStopped;
};

beforeEach(() => {
  vi.stubGlobal('confirm', confirm);
  window.addEventListener('popstate', router);
  window.history.pushState(null, '', '/houses');
  window.history.pushState(null, '', '/houses/UPL-0001');
});

afterEach(() => {
  window.removeEventListener('popstate', router);
  vi.unstubAllGlobals();
  router.mockReset();
  confirm.mockReset();
});

describe('useLeaveGuard', () => {
  it('asks on Back, and stays on the page when the answer is no', async () => {
    guard(true);
    confirm.mockReturnValue(false);
    await goBack();
    expect(confirm).toHaveBeenCalledExactlyOnceWith('Leave without saving your changes?');
    expect(window.location.pathname).toBe('/houses/UPL-0001');
    expect(router).not.toHaveBeenCalled();
    await goBack();
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('stays on the page after Forward, and still asks for links to that other page', async () => {
    await goBack();
    router.mockReset();
    guard(true);
    confirm.mockReturnValue(false);
    await move(1);
    expect(confirm).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe('/houses');
    expect(router).not.toHaveBeenCalled();
    expect(clickLink('/houses/UPL-0001')).toBe(true);
  });

  it('stays on the page after going back several pages at once', async () => {
    window.history.pushState(null, '', '/houses/UPL-0001/prices');
    guard(true);
    confirm.mockReturnValue(false);
    await move(-2);
    expect(confirm).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe('/houses/UPL-0001/prices');
    expect(router).not.toHaveBeenCalled();
  });

  it('goes back when the answer is yes', async () => {
    guard(true);
    confirm.mockReturnValue(true);
    await goBack();
    expect(window.location.pathname).toBe('/houses');
    expect(router).toHaveBeenCalledOnce();
  });

  it('asks before a link to another page, not one to this page', () => {
    guard(true);
    confirm.mockReturnValue(false);
    expect(clickLink('/houses/UPL-0001/prices')).toBe(true);
    expect(clickLink('/houses/UPL-0001')).toBe(false);
    expect(confirm).toHaveBeenCalledOnce();
  });

  it('has the browser ask on reload or close', () => {
    guard(true);
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });

  describe('with several on one page', () => {
    const several = (first: boolean, second: boolean) =>
      renderHook(
        (on: { readonly first: boolean; readonly second: boolean }) => {
          useLeaveGuard(on.first);
          useLeaveGuard(on.second);
        },
        { wrapper, initialProps: { first, second } },
      );

    it('still asks on Back when the one that came later has ended', async () => {
      const { rerender } = several(true, false);
      rerender({ first: true, second: true });
      rerender({ first: true, second: false });
      confirm.mockReturnValue(false);
      await goBack();
      expect(confirm).toHaveBeenCalledOnce();
      expect(window.location.pathname).toBe('/houses/UPL-0001');
      expect(router).not.toHaveBeenCalled();
    });

    it('asks once for a link and once for Back', async () => {
      several(true, true);
      confirm.mockReturnValue(true);
      expect(clickLink('/houses')).toBe(false);
      expect(confirm).toHaveBeenCalledOnce();
      await goBack();
      expect(confirm).toHaveBeenCalledTimes(2);
      expect(router).toHaveBeenCalledOnce();
    });

    it('asks nothing once all have ended', async () => {
      const { rerender } = several(true, true);
      rerender({ first: false, second: false });
      expect(clickLink('/houses')).toBe(false);
      await goBack();
      expect(confirm).not.toHaveBeenCalled();
    });
  });

  it('asks nothing without changes, or once they are saved', async () => {
    const { rerender } = guard(true);
    rerender({ hasChanges: false });
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
    expect(clickLink('/houses')).toBe(false);
    await goBack();
    expect(window.location.pathname).toBe('/houses');
    expect(confirm).not.toHaveBeenCalled();
  });
});
