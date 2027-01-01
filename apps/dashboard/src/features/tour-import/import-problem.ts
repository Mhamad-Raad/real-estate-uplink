import { isUplinkApiError } from '@uplink/api-client';
import type { TourImportRoom, TourRuleCode } from '@uplink/contracts';
import { refusedRuleOf } from '@/lib/write-error';
import type { FolderProblem } from './export-folder';

/** The rules the API may name for a folder; others are a plain failure. */
const RULES = [
  'pano_xml_invalid',
  'too_many_rooms',
  'too_many_doors',
  'too_many_files',
  'import_running',
  'listing_archived',
] as const satisfies readonly TourRuleCode[];

/** Why a picked folder did not become an import. */
export type ImportProblem =
  | {
      readonly kind:
        | FolderProblem
        | (typeof RULES)[number]
        | 'unreadable'
        | 'signed_out'
        | 'offline'
        | 'forbidden'
        | 'failed';
    }
  /** `missing_more`: rooms of the import arrived before, so not nothing was sent. */
  | { readonly kind: 'missing' | 'missing_more'; readonly files: number; readonly example: string }
  | { readonly kind: 'too_large'; readonly room: TourImportRoom };

export const importProblemOf = (error: unknown): ImportProblem => {
  const kind = refusedRuleOf(error, RULES);
  if (kind !== undefined) return { kind };
  // The browser could not read the folder: it was moved, or its drive is gone.
  if (error instanceof DOMException) return { kind: 'unreadable' };
  if (!isUplinkApiError(error)) return { kind: 'failed' };
  switch (error.code) {
    case 'UNAUTHENTICATED':
      return { kind: 'signed_out' };
    case 'NETWORK':
      return { kind: 'offline' };
    case 'FORBIDDEN':
      return { kind: 'forbidden' };
    default:
      return { kind: 'failed' };
  }
};
