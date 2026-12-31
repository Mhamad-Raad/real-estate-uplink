'use client';

import { DOCUMENTS_PER_LISTING, MEDIA_MAX_BYTES, PHOTO_LIMITS } from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import type { UploadKind } from './file-check';
import type { UploadProblem } from './upload-problem';

const BYTES_PER_MB = 1024 * 1024;
export const megabytes = (bytes: number) => formatNumber(bytes / BYTES_PER_MB);
/** A tiny file still has a size. */
export const sizeOf = (bytes: number) => megabytes(Math.max(bytes, BYTES_PER_MB / 10));

export const useProblemWords = (kind: UploadKind) => {
  const { t } = useTranslation();
  const isDocument = kind === 'document';
  const wordsFor = (problem: UploadProblem) => {
    if (isDocument && problem === 'type_not_allowed') return 'document_type';
    if (isDocument && problem === 'too_many_files') return 'too_many_documents';
    return problem;
  };
  return (problem: UploadProblem) =>
    t(`dashboardUploads.problems.${wordsFor(problem)}`, {
      megabytes: megabytes(MEDIA_MAX_BYTES[kind]),
      files: formatNumber(isDocument ? DOCUMENTS_PER_LISTING : PHOTO_LIMITS.perListing),
    });
};
