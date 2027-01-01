'use client';

import { FolderOpen } from 'lucide-react';
import { type DragEvent, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, cn } from '@/ui';
import { canPickFolders, folderOfDrop, folderOfFiles } from './export-folder';
import type { ImportWork } from './use-import-work';
import { useProblemWords } from './use-words';

const neverChanges = () => () => undefined;

const holdsFiles = ({ dataTransfer }: DragEvent) => dataTransfer.types.includes('Files');

/** What was dropped. It must be read before the event ends; the files themselves can wait. */
const entriesOf = ({ dataTransfer }: DragEvent) =>
  [...dataTransfer.items]
    .filter(({ kind }) => kind === 'file')
    .map((item) => item.webkitGetAsEntry());

const useDrop = (pick: ImportWork['pick']) => {
  const [isOver, setIsOver] = useState(false);
  return {
    isOver,
    handlers: {
      onDragOver: (event: DragEvent) => {
        if (!holdsFiles(event)) return;
        event.preventDefault();
        setIsOver(true);
      },
      onDragLeave: () => {
        setIsOver(false);
      },
      onDrop: (event: DragEvent) => {
        setIsOver(false);
        if (!holdsFiles(event)) return;
        event.preventDefault();
        const dropped = entriesOf(event);
        void pick(() => folderOfDrop(dropped));
      },
    },
  };
};

/** Picking the output folder in a window or by dropping it here, and what was wrong with it. */
export const FolderPicker = ({
  work,
  isSame = false,
}: {
  readonly work: Pick<ImportWork, 'pick' | 'problem' | 'isReading'>;
  /** To go on with the import under way. */
  readonly isSame?: boolean;
}) => {
  const { t } = useTranslation();
  const problemWords = useProblemWords();
  const input = useRef<HTMLInputElement>(null);
  const { isOver, handlers } = useDrop(work.pick);
  const canPick = useSyncExternalStore(neverChanges, canPickFolders, () => true);
  const { problem, isReading } = work;
  if (!canPick) {
    return (
      <p role="note" className="rounded-input bg-warning/12 p-4 text-body text-text">
        {t('dashboardTourImport.cannotPick')}
      </p>
    );
  }
  return (
    <>
      <div
        {...handlers}
        className={cn(
          'flex flex-wrap items-center gap-3 rounded-input border border-dashed border-text-4/70 bg-surface-2 p-4',
          isOver && 'border-accent bg-accent/10',
        )}
      >
        <input
          ref={input}
          type="file"
          hidden
          webkitdirectory=""
          data-kind="tour-folder"
          onChange={({ currentTarget }) => {
            const picked = [...(currentTarget.files ?? [])];
            // So that picking the same folder again is a change.
            currentTarget.value = '';
            void work.pick(() => folderOfFiles(picked));
          }}
        />
        <Button
          isLoading={isReading}
          onClick={() => {
            input.current?.click();
          }}
        >
          <FolderOpen aria-hidden className="size-5" />
          {t(isSame ? 'dashboardTourImport.pickSame' : 'dashboardTourImport.pick')}
        </Button>
        <span className="text-caption text-text-3">{t('dashboardTourImport.drop')}</span>
      </div>
      {problem !== undefined && (
        <p role="alert" className="rounded-input bg-danger/12 p-4 text-body text-text">
          {problemWords(problem)}
        </p>
      )}
    </>
  );
};
