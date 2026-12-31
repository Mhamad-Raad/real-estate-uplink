'use client';

import {
  type MediaFailure,
  pickText,
  ROOM_PACK_MAX_BYTES,
  TOUR_LIMITS,
  type TourImportRoom,
} from '@uplink/contracts';
import { formatNumber, isolate, isolateLtr } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/lib/use-locale';
import type { ImportProblem } from './import-problem';
import type { RoomView } from './room-view';

const BYTES_PER_MB = 1024 * 1024;

export const useRoomName = () => {
  const locale = useLocale();
  return ({ name }: TourImportRoom) => pickText(name, locale);
};

export const useProblemWords = () => {
  const { t } = useTranslation();
  const roomName = useRoomName();
  return (problem: ImportProblem) => {
    switch (problem.kind) {
      case 'missing':
      case 'missing_more':
        return t(`dashboardTourImport.problems.${problem.kind}`, {
          files: formatNumber(problem.files),
          example: isolateLtr(problem.example),
        });
      case 'too_large':
        return t('dashboardTourImport.problems.too_large', {
          room: isolate(roomName(problem.room)),
          megabytes: formatNumber(ROOM_PACK_MAX_BYTES / BYTES_PER_MB),
        });
      case 'too_many_rooms':
        return t('dashboardTourImport.problems.too_many_rooms', {
          rooms: formatNumber(TOUR_LIMITS.scenes),
        });
      case 'too_many_doors':
        return t('dashboardTourImport.problems.too_many_doors', {
          doors: formatNumber(TOUR_LIMITS.linksPerScene),
        });
      case 'listing_archived':
        return t('dashboardTourImport.archived');
      default:
        return t(`dashboardTourImport.problems.${problem.kind}`);
    }
  };
};

/** What staff can do about it; the exact reason would not help them. */
const FAILURES = {
  type_not_allowed: 'damaged',
  upload_incomplete: 'damaged',
  image_unreadable: 'damaged',
  not_panorama: 'damaged',
  image_too_large: 'too_large',
  panorama_too_small: 'too_small',
  processing_failed: 'not_finished',
} as const satisfies Readonly<Record<MediaFailure, string>>;

export const useStateWords = () => {
  const { t } = useTranslation();
  return (view: RoomView) => {
    switch (view.kind) {
      case 'sending':
        return t('dashboardTourImport.states.sending', { percent: formatNumber(view.percent) });
      case 'stopped':
        return t(`dashboardTourImport.roomProblems.${view.problem}`);
      case 'refused':
        return t(`dashboardTourImport.failures.${FAILURES[view.failure]}`);
      case 'waiting':
      case 'preparing':
      case 'ready':
      case 'unsent':
        return t(`dashboardTourImport.states.${view.kind}`);
    }
  };
};
