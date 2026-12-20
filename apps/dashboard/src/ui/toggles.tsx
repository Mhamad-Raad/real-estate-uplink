'use client';

import { Check } from 'lucide-react';
import { Checkbox as RadixCheckbox, Switch as RadixSwitch } from 'radix-ui';
import type { ReactNode } from 'react';
import { focusRing } from './button-styles';
import { cn } from './cn';

type ToggleProps = {
  readonly label: ReactNode;
  readonly checked?: boolean;
  readonly defaultChecked?: boolean;
  readonly onCheckedChange?: (checked: boolean) => void;
  readonly disabled?: boolean;
};

/** The whole row is the label, so the touch target covers the text too. */
const Row = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
  <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-body text-text">
    {children}
    {label}
  </label>
);

const pick = ({ checked, defaultChecked, onCheckedChange, disabled }: ToggleProps) => ({
  ...(checked !== undefined && { checked }),
  ...(defaultChecked !== undefined && { defaultChecked }),
  ...(disabled !== undefined && { disabled }),
  ...(onCheckedChange && {
    onCheckedChange: (value: boolean | 'indeterminate') => {
      onCheckedChange(value === true);
    },
  }),
});

// text-4 keeps the unchecked edge at 3:1 or more in both themes (WCAG 1.4.11).
export const Checkbox = (props: ToggleProps) => (
  <Row label={props.label}>
    <RadixCheckbox.Root
      {...pick(props)}
      className={cn(
        'flex size-6 shrink-0 items-center justify-center rounded-[6px] border-2 border-text-4 bg-surface-2',
        'data-[state=checked]:border-accent data-[state=checked]:bg-accent',
        focusRing,
      )}
    >
      <RadixCheckbox.Indicator>
        <Check aria-hidden className="size-4 text-on-accent" />
      </RadixCheckbox.Indicator>
    </RadixCheckbox.Root>
  </Row>
);

export const Switch = (props: ToggleProps) => (
  <Row label={props.label}>
    <RadixSwitch.Root
      {...pick(props)}
      className={cn(
        'relative h-7 w-12 shrink-0 rounded-pill border-2 border-text-4 bg-surface-2',
        'transition-colors duration-(--duration-fast) data-[state=checked]:border-accent data-[state=checked]:bg-accent',
        focusRing,
      )}
    >
      <RadixSwitch.Thumb
        className={cn(
          'block size-5 translate-x-0.5 rounded-pill bg-text-3 transition-transform duration-(--duration-fast)',
          'data-[state=checked]:translate-x-5.5 data-[state=checked]:bg-on-accent',
          'rtl:-translate-x-0.5 rtl:data-[state=checked]:-translate-x-5.5 motion-reduce:transition-none',
        )}
      />
    </RadixSwitch.Root>
  </Row>
);
