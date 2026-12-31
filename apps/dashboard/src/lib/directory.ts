'use client';

import { useStaffAreas, useTeam } from '@uplink/api-client';
import { pickText } from '@uplink/contracts';
import { useMemo } from 'react';
import { useLocale } from './use-locale';

/** The team, names by id, and who work can go to. Names are people's own. */
export const useMembers = () => {
  const team = useTeam();
  return useMemo(() => {
    const members = team.data ?? [];
    const byId = new Map(members.map((member) => [member.id, member]));
    return {
      all: members,
      nameOf: (id: string | null) => (id === null ? undefined : byId.get(id)?.name),
      /** Who work can go to: active members, plus the current assignee even when switched off. */
      choicesFor: (current: string | null) =>
        members.filter(({ id, isActive }) => isActive || id === current),
    };
  }, [team.data]);
};

/** Area names in the page's language, by id. */
export const useAreaNames = () => {
  const areas = useStaffAreas();
  const locale = useLocale();
  return useMemo(() => {
    const byId = new Map((areas.data ?? []).map((area) => [area.id, area]));
    return (id: string) => {
      const area = byId.get(id);
      return area ? pickText(area.name, locale) : '';
    };
  }, [areas.data, locale]);
};
