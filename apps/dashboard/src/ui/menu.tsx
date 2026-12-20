'use client';

import { Check } from 'lucide-react';
import { DropdownMenu as Radix } from 'radix-ui';
import { useId, type ReactNode } from 'react';
import { cn } from './cn';

const itemStyles =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-chip px-3 text-body text-text outline-none data-highlighted:bg-surface-2 data-disabled:cursor-not-allowed data-disabled:opacity-50';

export const Menu = ({
  trigger,
  children,
}: {
  readonly trigger: ReactNode;
  readonly children: ReactNode;
}) => (
  <Radix.Root>
    <Radix.Trigger asChild>{trigger}</Radix.Trigger>
    <Radix.Portal>
      <Radix.Content
        align="end"
        sideOffset={8}
        className="z-50 min-w-56 rounded-input border border-line bg-surface p-1 shadow-featured animate-fade-in motion-reduce:animate-none"
      >
        {children}
      </Radix.Content>
    </Radix.Portal>
  </Radix.Root>
);

export const MenuLabel = ({
  id,
  children,
}: {
  readonly id?: string;
  readonly children: ReactNode;
}) => (
  <Radix.Label id={id} className="px-3 pt-2 pb-1 text-caption text-text-3">
    {children}
  </Radix.Label>
);

export const MenuSeparator = () => <Radix.Separator className="my-1 h-px bg-line" />;

export const MenuItem = ({
  children,
  onSelect,
  disabled,
}: {
  readonly children: ReactNode;
  readonly onSelect?: () => void;
  readonly disabled?: boolean;
}) => (
  <Radix.Item
    className={itemStyles}
    {...(onSelect && { onSelect })}
    {...(disabled !== undefined && { disabled })}
  >
    {children}
  </Radix.Item>
);

type MenuChoiceProps<Value extends string> = {
  readonly label: string;
  readonly value: Value;
  readonly options: readonly { readonly value: Value; readonly label: ReactNode }[];
  readonly onChange: (value: Value) => void;
  readonly disabled?: boolean;
};

/** A group where one option is picked, such as the language. */
export const MenuChoice = <Value extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: MenuChoiceProps<Value>) => {
  const labelId = useId();
  return (
    <Radix.Group aria-labelledby={labelId}>
      <MenuLabel id={labelId}>{label}</MenuLabel>
      <Radix.RadioGroup
        value={value}
        onValueChange={(next) => {
          const option = options.find((item) => item.value === next);
          if (option) onChange(option.value);
        }}
      >
        {options.map((option) => (
          <Radix.RadioItem
            key={option.value}
            disabled={disabled}
            value={option.value}
            className={cn(itemStyles, 'justify-between')}
          >
            {option.label}
            <Radix.ItemIndicator>
              <Check aria-hidden className="size-4 text-accent" />
            </Radix.ItemIndicator>
          </Radix.RadioItem>
        ))}
      </Radix.RadioGroup>
    </Radix.Group>
  );
};
