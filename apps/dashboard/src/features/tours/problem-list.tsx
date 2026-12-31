'use client';

import { useTranslation } from 'react-i18next';
import { Button } from '@/ui';
import type { DraftProblem } from './tour-draft';

/** What stops a save, named by room, read out as soon as it appears. */
export const ProblemList = ({
  problems,
  roomName,
  onAddDoor,
}: {
  readonly problems: readonly DraftProblem[];
  readonly roomName: (sceneId: string) => string;
  /** Starts placing a door to a room nothing leads to; undefined for those who may not. */
  readonly onAddDoor: ((sceneId: string) => void) | undefined;
}) => {
  const { t } = useTranslation();
  if (problems.length === 0) return null;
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
    <section role="status" className="flex flex-col gap-2 rounded-input bg-danger/12 p-4">
      <h2 className="text-body-strong text-danger">{t('dashboardTours.problems.title')}</h2>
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
