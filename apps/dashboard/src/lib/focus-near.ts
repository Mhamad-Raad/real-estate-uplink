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
    if (target?.isConnected === true) {
      target.focus();
      return;
    }
    if (heading === null || heading === undefined) return;
    heading.tabIndex = -1;
    heading.focus();
  };
};
