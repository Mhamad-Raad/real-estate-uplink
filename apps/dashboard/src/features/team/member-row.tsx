'use client';

import { useTeam, useUpdateStaff } from '@uplink/api-client';
import { keepsAnOwner, type StaffMember, type StaffRole, staffRoleSchema } from '@uplink/contracts';
import { formatDate } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/lib/use-locale';
import { writeErrorOf } from '@/lib/write-error';
import { Badge, Select, Switch, TableCell, TableRow, toast } from '@/ui';
import { memberUpdate, needsTwoStep } from './team-rules';

type MemberRowProps = {
  readonly member: StaffMember;
  readonly team: readonly StaffMember[];
  readonly canManage: boolean;
};

/** Changes one member with the version read; refuses to leave the team without an owner. */
const useChange = ({ member, team }: MemberRowProps) => {
  const { t } = useTranslation();
  const update = useUpdateStaff(member.id);
  const teamQuery = useTeam();
  const change = (next: { readonly role?: StaffRole; readonly isActive?: boolean }) => {
    const request = memberUpdate(member, next);
    if (!keepsAnOwner(team, member.id, request)) {
      toast.error(t('dashboardTeam.lastOwner'));
      return;
    }
    update.mutate(request, {
      onSuccess: () => toast.success(t('dashboardTeam.saved')),
      onError: (error) => {
        const kind = writeErrorOf(error);
        // The only change the API refuses as invalid here is one that leaves no active owner.
        const word = { conflict: 'conflict', invalid: 'lastOwner', failed: 'failed' } as const;
        toast.error(t(`dashboardTeam.${word[kind]}`));
        if (kind !== 'failed') void teamQuery.refetch();
      },
    });
  };
  return { change, isPending: update.isPending };
};

const RoleCell = (props: MemberRowProps & ReturnType<typeof useChange>) => {
  const { t } = useTranslation();
  const { member, canManage, change, isPending } = props;
  if (!canManage) return <>{t(`dashboardTeam.roles.${member.role}`)}</>;
  return (
    // `relative` keeps the select's hidden native control inside the table's scrolling box.
    <fieldset disabled={isPending} className="relative w-44">
      <Select<StaffRole>
        id={`role-${member.id}`}
        aria-label={t('dashboardTeam.roleOf', { name: member.name })}
        placeholder={t(`dashboardTeam.roles.${member.role}`)}
        value={member.role}
        options={staffRoleSchema.options.map((role) => ({
          value: role,
          label: t(`dashboardTeam.roles.${role}`),
        }))}
        onValueChange={(role) => {
          change({ role });
        }}
      />
    </fieldset>
  );
};

export const MemberRow = (props: MemberRowProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const { member, canManage } = props;
  const writes = useChange(props);
  return (
    <TableRow>
      <TableCell className="text-body-strong">
        <span dir="auto">{member.name}</span>
      </TableCell>
      <TableCell>
        <span dir="ltr">{member.email}</span>
      </TableCell>
      <TableCell>
        <RoleCell {...props} {...writes} />
      </TableCell>
      <TableCell>
        {canManage ? (
          <div className="relative">
            <Switch
              label={
                <span className="sr-only">
                  {t('dashboardTeam.activeOf', { name: member.name })}
                </span>
              }
              checked={member.isActive}
              disabled={writes.isPending}
              onCheckedChange={(isActive) => {
                writes.change({ isActive });
              }}
            />
          </div>
        ) : (
          <Badge tone={member.isActive ? 'success' : 'neutral'}>
            {t(member.isActive ? 'dashboardTeam.active' : 'dashboardTeam.inactive')}
          </Badge>
        )}
      </TableCell>
      <TableCell>
        <Badge tone={member.hasTotp ? 'success' : needsTwoStep(member) ? 'warning' : 'neutral'}>
          {t(member.hasTotp ? 'dashboardTeam.twoStepOn' : 'dashboardTeam.twoStepOff')}
        </Badge>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {member.lastActiveAt === null
          ? t('dashboardTeam.never')
          : formatDate(new Date(member.lastActiveAt), locale)}
      </TableCell>
    </TableRow>
  );
};
