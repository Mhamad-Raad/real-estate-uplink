const focusOn = (element: HTMLElement | null | undefined) => {
  if (element === null || element === undefined) return;
  element.tabIndex = -1;
  element.focus();
};

/** For a button that goes when it is pressed: the keyboard stays on its row. */
export const focusRow = (control: Element) => {
  focusOn(control.closest('li'));
};

/** The same, for a button that belongs to no row. */
export const focusSection = (control: Element) => {
  focusOn(control.closest('section')?.querySelector('h2'));
};

/** For a button in the page's header that goes, with nothing in its place. */
export const focusPageTitle = (near: Element) => {
  focusOn(near.closest('main')?.querySelector('h1'));
};

/**
 * Where the keyboard goes when the list row holding `control` is taken away: the same place in the
 * row beside it, or the heading of its section. Found before the row goes, as after it there is
 * nothing to start from. Without this the focus falls back to the top of the page.
 */
export const focusBeside = (control: Element) => {
  const row = control.closest('li');
  const beside = row?.nextElementSibling ?? row?.previousElementSibling;
  const buttons = row === null ? [] : [...row.querySelectorAll('button')];
  const fromEnd = buttons.findIndex((button) => button === control || button.contains(control));
  const target =
    beside === null || beside === undefined
      ? null
      : [...beside.querySelectorAll('button')].at(fromEnd - buttons.length);
  const heading = control.closest('section')?.querySelector('h2');
  return () => {
    if (target?.isConnected === true) target.focus();
    else focusOn(heading);
  };
};

/**
 * The same, for a row that asks before it goes: `restore` puts the focus back on `control`, or
 * beside the row once that was removed.
 */
export const rowFocus = (control: HTMLElement) => {
  const goBeside = focusBeside(control);
  let isRemoved = false;
  return {
    markRemoved: () => {
      isRemoved = true;
    },
    restore: () => {
      if (!isRemoved && control.isConnected) control.focus();
      else goBeside();
    },
  };
};
export type RowFocus = ReturnType<typeof rowFocus>;
