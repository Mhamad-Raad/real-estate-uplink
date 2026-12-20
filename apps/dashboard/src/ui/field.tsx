'use client';

import { useId, type ReactNode } from 'react';
import { focusRing } from './button-styles';
import { cn } from './cn';

export type ControlProps = {
  readonly id: string;
  readonly 'aria-describedby'?: string;
  readonly 'aria-invalid'?: true;
};

type FieldProps = {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
  readonly children: (control: ControlProps) => ReactNode;
};

/** A label, the control, and a hint or an error that screen readers read with it. */
export const Field = ({ label, hint, error, children }: FieldProps) => {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-caption text-text-2">
        {label}
      </label>
      {children({
        id,
        ...(note !== undefined && { 'aria-describedby': noteId }),
        ...(error !== undefined && { 'aria-invalid': true }),
      })}
      {note !== undefined && (
        <p
          id={noteId}
          // An error that appears later is read out at once, not only on the next focus.
          {...(error !== undefined && { role: 'alert' })}
          className={cn('text-caption', error === undefined ? 'text-text-3' : 'text-danger')}
        >
          {note}
        </p>
      )}
    </div>
  );
};

export const controlStyles = cn(
  'w-full min-h-11 rounded-input border border-text-4/70 bg-surface-2 px-4 text-body text-text',
  'placeholder:text-text-4 focus-visible:border-accent',
  focusRing,
  'aria-invalid:border-danger disabled:opacity-60',
);
