'use client';

import { Check } from 'lucide-react';
import { Checkbox as RadixCheckbox, Switch as RadixSwitch } from 'radix-ui';
import type { ReactNode } from 'react';
import { useId } from 'react';
import { focusRing } from './button';
import { cn } from './cn';

type ToggleProps = {
  readonly label: ReactNode;
  readonly checked?: boolean;
  readonly defaultChecked?: boolean;
  readonly onCheckedChange?: (checked: boolean) => void;
  readonly disabled?: boolean;
};

const Row = ({ id, label, children }: { id: string; label: ReactNode; children: ReactNode }) => (
  <div className="flex min-h-11 items-center gap-3">
    {children}
    <label htmlFor={id} className="text-body text-text">
      {label}
    </label>
  </div>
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

export const Checkbox = (props: ToggleProps) => {
  const id = useId();
  return (
    <Row id={id} label={props.label}>
      <RadixCheckbox.Root
        id={id}
        {...pick(props)}
        className={cn(
          'flex size-6 items-center justify-center rounded-[6px] border border-line-strong bg-surface-2',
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
};

export const Switch = (props: ToggleProps) => {
  const id = useId();
  return (
    <Row id={id} label={props.label}>
      <RadixSwitch.Root
        id={id}
        {...pick(props)}
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-pill border border-line-strong bg-surface-2',
          'transition-colors duration-(--duration-fast) data-[state=checked]:border-accent data-[state=checked]:bg-accent',
          focusRing,
        )}
      >
        <RadixSwitch.Thumb
          className={cn(
            'block size-5 translate-x-0.5 rounded-pill bg-text transition-transform duration-(--duration-fast)',
            'data-[state=checked]:translate-x-5.5 data-[state=checked]:bg-on-accent',
            'rtl:-translate-x-0.5 rtl:data-[state=checked]:-translate-x-5.5 motion-reduce:transition-none',
          )}
        />
      </RadixSwitch.Root>
    </Row>
  );
};
