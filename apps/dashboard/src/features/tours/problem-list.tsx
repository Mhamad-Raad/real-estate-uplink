'use client';

import { useTranslation } from 'react-i18next';
import { Button, cn } from '@/ui';
import { type DraftProblem, stopsSave } from './tour-draft';

type ProblemListProps = {
  readonly problems: readonly DraftProblem[];
  readonly roomName: (sceneId: string) => string;
  /** Starts placing a door to a room nothing leads to; undefined for those who may not. */
  readonly onAddDoor: ((sceneId: string) => void) | undefined;
};

const Problems = ({
  problems,
  roomName,
  onAddDoor,
  before,
}: ProblemListProps & { readonly before: 'save' | 'publish' }) => {
  const { t } = useTranslation();
  if (problems.length === 0) return null;
  const isSave = before === 'save';
  const text = (problem: DraftProblem) => {
    switch (problem.kind) {
      case 'invalid':
        return t('dashboardTours.problems.invalid');
      case 'missingName':
      case 'missingInfoTitle':
      case 'unreachable':
        return t(`dashboardTours.problems.${problem.kind}`, { room: roomName(problem.sceneId) });
    }
  };
  return (
    <section
      className={cn(
        'flex flex-col gap-2 rounded-input p-4',
        isSave ? 'bg-danger/12' : 'bg-warning/12',
      )}
    >
      <h2 className={cn('text-body-strong', isSave ? 'text-danger' : 'text-text')}>
        {t(isSave ? 'dashboardTours.problems.title' : 'dashboardTours.problems.titlePublish')}
      </h2>
      <ul className="list-disc ps-5 text-body text-text">
        {problems.map((problem) => (
          <li key={`${problem.kind}-${problem.kind === 'invalid' ? '' : problem.sceneId}`}>
            {text(problem)}
            {problem.kind === 'unreachable' && onAddDoor !== undefined && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  onAddDoor(problem.sceneId);
                }}
              >
                {t('dashboardTours.problems.addDoor', { room: roomName(problem.sceneId) })}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};

/** What stops a save and what only stops publishing, named by room, read out as soon as it appears. */
export const ProblemList = ({ problems, ...rest }: ProblemListProps) => (
  <div role="status" className={problems.length > 0 ? 'flex flex-col gap-4' : 'sr-only'}>
    <Problems before="save" problems={problems.filter(stopsSave)} {...rest} />
    <Problems
      before="publish"
      problems={problems.filter((problem) => !stopsSave(problem))}
      {...rest}
    />
  </div>
);
