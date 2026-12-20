'use client';

import { Tabs as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import { focusRing } from './button-styles';
import { cn } from './cn';

type TabsProps<Value extends string> = {
  readonly label: string;
  readonly tabs: readonly {
    readonly value: Value;
    readonly label: string;
    readonly content: ReactNode;
  }[];
  readonly defaultValue: Value;
};

export const Tabs = <Value extends string>({ label, tabs, defaultValue }: TabsProps<Value>) => (
  <Radix.Root defaultValue={defaultValue} className="flex flex-col gap-4">
    <Radix.List aria-label={label} className="flex w-fit gap-1 rounded-pill bg-surface-2 p-1">
      {tabs.map((tab) => (
        <Radix.Trigger
          key={tab.value}
          value={tab.value}
          className={cn(
            'min-h-11 rounded-pill px-4 text-body-strong text-text-2 transition-colors duration-(--duration-fast)',
            'data-[state=active]:bg-accent data-[state=active]:text-on-accent',
            focusRing,
          )}
        >
          {tab.label}
        </Radix.Trigger>
      ))}
    </Radix.List>
    {tabs.map((tab) => (
      <Radix.Content key={tab.value} value={tab.value} className={focusRing}>
        {tab.content}
      </Radix.Content>
    ))}
  </Radix.Root>
);
