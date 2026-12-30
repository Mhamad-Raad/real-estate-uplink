'use client';

import { MEDIA_TYPES } from '@uplink/contracts';
import { Upload } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { focusSection } from '@/lib/focus-near';
import { Button } from '@/ui';
import type { UploadKind } from './file-check';
import type { Uploads } from './use-uploads';
import { useProblemWords } from './use-words';

/** The button that opens the file window, and what was wrong with the files picked in it. */
export const PickFiles = ({
  kind,
  label,
  uploads,
  isDisabled,
}: {
  readonly kind: UploadKind;
  readonly label: string;
  readonly uploads: Uploads;
  readonly isDisabled: boolean;
}) => {
  const { t } = useTranslation();
  const problemWords = useProblemWords(kind);
  const input = useRef<HTMLInputElement>(null);
  const { refused, isLoadFailed } = uploads;
  return (
    <>
      <div>
        <input
          ref={input}
          type="file"
          hidden
          data-kind={kind}
          multiple={kind === 'photo'}
          accept={MEDIA_TYPES[kind].join()}
          onChange={({ currentTarget }) => {
            const picked = [...(currentTarget.files ?? [])];
            // So that picking the same file again is a change.
            currentTarget.value = '';
            void uploads.pick(picked);
          }}
        />
        <Button
          variant="secondary"
          disabled={isDisabled}
          isLoading={uploads.isChecking}
          onClick={() => {
            input.current?.click();
          }}
        >
          <Upload aria-hidden className="size-5" />
          {label}
        </Button>
      </div>
      {isLoadFailed && (
        <p role="alert" className="text-body text-danger">
          {t('dashboardUploads.loadFailed')}
        </p>
      )}
      {refused.length > 0 && (
        <div
          role="alert"
          className="flex flex-col items-start gap-2 rounded-input bg-danger/12 p-4"
        >
          <p className="text-body-strong text-danger">{t('dashboardUploads.refused')}</p>
          <ul className="flex max-h-64 w-full flex-col gap-2 overflow-y-auto text-body text-text">
            {refused.map(({ name, problem }, index) => (
              // Two refused files can share a name; the list never changes in place.
              <li key={`${String(index)}-${name}`} className="flex flex-col">
                <span className="truncate text-body-strong">
                  <bdi>{name}</bdi>
                </span>
                <span className="text-text-2">{problemWords(problem)}</span>
              </li>
            ))}
          </ul>
          <Button
            variant="ghost"
            size="sm"
            onClick={({ currentTarget }) => {
              focusSection(currentTarget);
              uploads.dismiss();
            }}
          >
            {t('dashboardUploads.dismiss')}
          </Button>
        </div>
      )}
    </>
  );
};
