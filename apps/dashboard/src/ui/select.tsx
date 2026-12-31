'use client';

import { getNonce } from 'get-nonce';
import { Check, ChevronDown } from 'lucide-react';
import { Select as Radix } from 'radix-ui';
import { useState } from 'react';
import type { ControlProps } from './field';
import { cn } from './cn';
import { controlStyles } from './field';

type SelectProps<Value extends string> = ControlProps & {
  readonly options: readonly { readonly value: Value; readonly label: string }[];
  readonly placeholder: string;
  readonly value?: Value;
  readonly onValueChange?: (value: Value) => void;
  /** A choice is being saved: the list does not open. The keyboard stays where it is. */
  readonly isBusy?: boolean;
};

export const Select = <Value extends string>({
  options,
  placeholder,
  value,
  onValueChange,
  isBusy = false,
  ...control
}: SelectProps<Value>) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Radix.Root
      open={isOpen}
      onOpenChange={(next) => {
        setIsOpen(next && !isBusy);
      }}
      {...(value !== undefined && { value })}
      {...(onValueChange && {
        onValueChange: (next: string) => {
          const option = options.find((item) => item.value === next);
          if (option) onValueChange(option.value);
        },
      })}
    >
      <Radix.Trigger
        className={cn(
          controlStyles,
          'flex items-center justify-between gap-2 aria-disabled:opacity-60',
        )}
        {...control}
        {...(isBusy && { 'aria-disabled': true, 'aria-busy': true })}
      >
        <Radix.Value placeholder={placeholder} />
        <Radix.Icon>
          <ChevronDown aria-hidden className="size-4 text-text-3" />
        </Radix.Icon>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          position="popper"
          sideOffset={6}
          // A long list, such as the areas, scrolls inside the space there is.
          className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) rounded-input border border-line bg-surface p-1 text-text shadow-featured"
        >
          {/* It hides its own scroll bar with a style sheet. */}
          <Radix.Viewport nonce={getNonce()}>
            {options.map((option) => (
              <Radix.Item
                key={option.value}
                value={option.value}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-chip px-3 text-body outline-none data-highlighted:bg-surface-2"
              >
                <Radix.ItemText>{option.label}</Radix.ItemText>
                <Radix.ItemIndicator>
                  <Check aria-hidden className="size-4 text-accent" />
                </Radix.ItemIndicator>
              </Radix.Item>
            ))}
          </Radix.Viewport>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
};
