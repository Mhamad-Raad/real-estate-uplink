'use client';

import { useTeam } from '@uplink/api-client';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsSampleSection } from '@/lib/sample-sections';
import { useCan } from '@/lib/staff-role';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingRows,
  Sheet,
  Table,
  TableBody,
  TableHead,
  TableHeader,
} from '@/ui';
import { InviteForm } from './invite-form';
import { MemberRow } from './member-row';
import { needsTwoStep } from './team-rules';

const HEADERS = ['name', 'email', 'role', 'active', 'twoStep', 'lastActive'] as const;

/** The team: who has which role, who can sign in, and who still needs two-step sign-in. */
export const TeamBoard = () => {
  const { t } = useTranslation();
  const canManage = useCan('manageTeam');
  const team = useTeam();
  const [isInviting, setIsInviting] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const isSample = useIsSampleSection('team');
  const body = () => {
    if (team.isPending) return <LoadingRows />;
    if (team.data === undefined) return <ErrorState onRetry={() => void team.refetch()} />;
    if (team.data.length === 0) {
      return (
        <EmptyState title={t('dashboardTeam.emptyTitle')} body={t('dashboardTeam.emptyBody')} />
      );
    }
    return (
      <>
        {team.data.some(needsTwoStep) && (
          <p role="note" className="rounded-input border border-warning bg-surface-2 p-3 text-body">
            {t('dashboardTeam.twoStepNeeded')}
          </p>
        )}
        <Table label={t('dashboardTeam.table')}>
          <TableHead>
            <tr>
              {HEADERS.map((key) => (
                <TableHeader key={key}>{t(`dashboardTeam.${key}`)}</TableHeader>
              ))}
            </tr>
          </TableHead>
          <TableBody>
            {team.data.map((member) => (
              <MemberRow key={member.id} member={member} team={team.data} canManage={canManage} />
            ))}
          </TableBody>
        </Table>
      </>
    );
  };
  return (
    <div className="flex flex-col gap-6">
      {canManage ? (
        <Button
          className="self-start"
          // An invite to a sample team would reach nobody; the note on the page says so.
          disabled={isSample}
          onClick={() => {
            setIsInviting(true);
          }}
        >
          <UserPlus aria-hidden className="size-4" />
          {t('dashboardTeam.invite')}
        </Button>
      ) : (
        <p role="note" className="rounded-input bg-surface-2 p-3 text-body text-text-2">
          {t('dashboardTeam.readOnly')}
        </p>
      )}
      {body()}
      <Sheet
        open={isInviting}
        onOpenChange={setIsInviting}
        title={t('dashboardTeam.inviteTitle')}
        hasChanges={hasChanges}
      >
        {isInviting && team.data && (
          <InviteForm
            team={team.data}
            onDone={() => {
              setIsInviting(false);
            }}
            onChanged={setHasChanges}
          />
        )}
      </Sheet>
    </div>
  );
};
