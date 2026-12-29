'use client';

import { staffRoleSchema } from '@uplink/contracts';
import { useTranslation } from 'react-i18next';
import { useStaffRole } from '@/lib/staff-role';
import { MenuChoice, MenuSeparator } from '@/ui';

/** On sample data, which has no sign-in, the team picks the role to see each role's dashboard. */
export const RoleChoice = () => {
  const { t } = useTranslation();
  const { role, setRole } = useStaffRole();
  if (setRole === undefined) return null;
  const options = staffRoleSchema.options.map((value) => ({
    value,
    label: t(`dashboardTeam.roles.${value}`),
  }));
  return (
    <>
      <MenuChoice
        label={t('dashboardTeam.actAs')}
        value={role}
        options={options}
        onChange={setRole}
      />
      <MenuSeparator />
    </>
  );
};
