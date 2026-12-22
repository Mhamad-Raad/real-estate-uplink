'use client';

import { useId, type ReactNode } from 'react';
import { focusRing } from './button-styles';
import { cn } from './cn';
import { LogoGrid } from './logo-grid';

type ChoiceGroupProps<Value extends string> = {
  readonly label: string;
  readonly value: Value;
  readonly options: readonly { readonly value: Value; readonly label: ReactNode }[];
  readonly onChange: (value: Value) => void;
  /** Presses are ignored, for example while a save is on its way. */
  readonly isBusy?: boolean;
  /** Shows the loader next to the options. */
  readonly isSaving?: boolean;
};

/**
 * A titled row of buttons where one option is picked, such as the language. Buttons, not radios:
 * radios would apply a new language at every arrow key press.
 */
export const ChoiceGroup = <Value extends string>({
  label,
  value,
  options,
  onChange,
  isBusy = false,
  isSaving = false,
}: ChoiceGroupProps<Value>) => {
  const headingId = useId();
  return (
    <section className="flex flex-col gap-3">
      <h2 id={headingId} className="text-title-3 text-text-2">
        {label}
      </h2>
      <div
        role="group"
        aria-labelledby={headingId}
        aria-busy={isSaving || undefined}
        className="flex flex-wrap gap-2"
      >
        {options.map((option) => {
          const isCurrent = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isCurrent}
              // aria-disabled, not disabled: focus stays on the button while presses are ignored.
              aria-disabled={isBusy || undefined}
              onClick={() => {
                if (!isCurrent && !isBusy) onChange(option.value);
              }}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-pill bg-surface-2 px-5 text-body-strong text-text-2',
                'transition-colors duration-(--duration-fast) aria-disabled:cursor-progress',
                'aria-pressed:bg-accent aria-pressed:text-on-accent',
                focusRing,
              )}
            >
              {option.label}
            </button>
          );
        })}
        {isSaving && <LogoGrid size={18} isBlinking />}
      </div>
    </section>
  );
};
