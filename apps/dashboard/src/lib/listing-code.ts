import { listingCodeSchema } from '@uplink/contracts';
import { toLatinDigits } from '@uplink/i18n';

/** "upl 12", "UPL-0012" and "UPL-٠٠١٢" all mean the same house. */
export const codeOf = (typed: string) => {
  const compact = toLatinDigits(typed)
    .trim()
    .toUpperCase()
    .replace(/^UPL[\s-]*/, '');
  if (!/^\d{1,6}$/.test(compact)) return undefined;
  const code = `UPL-${compact.padStart(4, '0')}`;
  return listingCodeSchema.safeParse(code).success ? code : undefined;
};
