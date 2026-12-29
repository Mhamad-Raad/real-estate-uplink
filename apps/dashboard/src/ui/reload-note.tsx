'use client';

import { Button } from './button';

type ReloadNoteProps = {
  readonly title: string;
  readonly body: string;
  readonly reloadLabel: string;
  readonly isReloading?: boolean;
  readonly onReload: () => void;
};

/** A save that cannot go through until the page has the newest version. What was typed stays. */
export const ReloadNote = ({
  title,
  body,
  reloadLabel,
  isReloading = false,
  onReload,
}: ReloadNoteProps) => (
  <div
    role="alert"
    className="flex flex-col gap-3 rounded-card border border-warning/50 bg-warning/12 p-4"
  >
    <p className="text-body-strong text-text">{title}</p>
    <p className="text-body text-text-2">{body}</p>
    <div>
      <Button variant="secondary" isLoading={isReloading} onClick={onReload}>
        {reloadLabel}
      </Button>
    </div>
  </div>
);
