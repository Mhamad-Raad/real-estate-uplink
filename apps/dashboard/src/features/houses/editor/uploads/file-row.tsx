'use client';

import { RotateCw, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isolate } from '@uplink/i18n';
import { Button } from '@/ui';
import { sizeOf } from './use-words';

type FileRowProps = {
  readonly name: string;
  readonly bytes: number | null;
  readonly children: ReactNode;
  readonly percent?: number;
  readonly onRetry?: ((control: Element) => void) | undefined;
  readonly close: { readonly label: string; readonly onClick: (control: HTMLElement) => void };
  readonly isBusy?: boolean;
};

/** One file on its way: its name, how it goes, and what can be done with it. */
export const FileRow = ({
  name,
  bytes,
  children,
  percent,
  onRetry,
  close,
  isBusy = false,
}: FileRowProps) => {
  const { t } = useTranslation();
  const file = isolate(name);
  return (
    <li className="flex items-center gap-2 rounded-input border border-line bg-surface-2 py-1 ps-4 pe-1">
      <div className="flex min-w-0 grow flex-col gap-1 py-2">
        <p className="flex items-baseline gap-2">
          <span className="truncate text-body text-text" title={name}>
            <bdi>{name}</bdi>
          </span>
          {bytes !== null && (
            <span className="shrink-0 text-caption text-text-3">
              {t('dashboardUploads.rows.size', { megabytes: sizeOf(bytes) })}
            </span>
          )}
        </p>
        <div className="text-caption text-text-2">{children}</div>
        {percent !== undefined && (
          <div
            role="progressbar"
            aria-label={t('dashboardUploads.rows.progress', { file })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-1.5 overflow-hidden rounded-pill bg-line"
          >
            <div
              className="h-full rounded-pill bg-accent"
              style={{ width: `${String(percent)}%` }}
            />
          </div>
        )}
      </div>
      {onRetry !== undefined && (
        <Button
          variant="ghost"
          size="icon"
          isLoading={isBusy}
          onClick={({ currentTarget }) => {
            onRetry(currentTarget);
          }}
          aria-label={t('dashboardUploads.rows.retry', { file })}
        >
          <RotateCw aria-hidden className="size-5" />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        onClick={({ currentTarget }) => {
          close.onClick(currentTarget);
        }}
        aria-label={close.label}
      >
        <X aria-hidden className="size-5" />
      </Button>
    </li>
  );
};
