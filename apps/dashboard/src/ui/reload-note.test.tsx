import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ReloadNote } from './reload-note';

const inForm = (children: ReactNode) => <form>{children}</form>;
const inMarkedPart = (children: ReactNode) => <div data-reload-scope>{children}</div>;

const parts = (hasNote: boolean) => (
  <>
    <input aria-label="Off" disabled />
    <input aria-label="First" />
    <input aria-label="Second" />
    {hasNote && (
      <ReloadNote title="Changed" body="Read it again" reloadLabel="Reload" onReload={vi.fn()} />
    )}
  </>
);

describe('ReloadNote', () => {
  it.each([
    ['form', inForm],
    ['marked part', inMarkedPart],
  ])('hands the keyboard to the first field that works in its %s', (_name, frame) => {
    const { rerender } = render(frame(parts(true)));
    screen.getByRole('button', { name: 'Reload' }).focus();
    rerender(frame(parts(false)));
    expect(document.activeElement).toBe(screen.getByLabelText('First'));
  });

  it('leaves the keyboard alone when it is somewhere else', () => {
    const { rerender } = render(inForm(parts(true)));
    screen.getByLabelText('Second').focus();
    rerender(inForm(parts(false)));
    expect(document.activeElement).toBe(screen.getByLabelText('Second'));
  });
});
