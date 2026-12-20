import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field } from './field';

describe('Field', () => {
  it('links the label and the hint to the control', () => {
    render(
      <Field label="Title" hint="Shown to customers">
        {(control) => <input {...control} />}
      </Field>,
    );
    const input = screen.getByLabelText('Title');
    const noteId = input.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(noteId)?.textContent).toBe('Shown to customers');
    expect(input.hasAttribute('aria-invalid')).toBe(false);
  });

  it('marks the control invalid and announces the error', () => {
    render(
      <Field label="Title" hint="Shown to customers" error="Required">
        {(control) => <input {...control} />}
      </Field>,
    );
    expect(screen.getByLabelText('Title').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('Required');
  });
});
