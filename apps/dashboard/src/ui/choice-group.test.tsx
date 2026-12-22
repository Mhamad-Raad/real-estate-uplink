import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ChoiceGroup } from './choice-group';

const OPTIONS = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
] as const;

describe('ChoiceGroup', () => {
  it('names the group and marks the current option', () => {
    render(<ChoiceGroup label="Appearance" value="dark" options={OPTIONS} onChange={vi.fn()} />);
    expect(screen.getByRole('group', { name: 'Appearance' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Dark' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Light' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('calls back only for another option', () => {
    const onChange = vi.fn();
    render(<ChoiceGroup label="Appearance" value="dark" options={OPTIONS} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('light');
  });

  it('ignores presses while busy but keeps them focusable', () => {
    const onChange = vi.fn();
    render(
      <ChoiceGroup
        label="Appearance"
        value="dark"
        options={OPTIONS}
        onChange={onChange}
        isBusy
        isSaving
      />,
    );
    const light = screen.getByRole('button', { name: 'Light' });
    light.focus();
    fireEvent.click(light);
    expect(onChange).not.toHaveBeenCalled();
    expect(light.hasAttribute('disabled')).toBe(false);
    expect(light.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(light);
    expect(screen.getByRole('group').getAttribute('aria-busy')).toBe('true');
  });
});
