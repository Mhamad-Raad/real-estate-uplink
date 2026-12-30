import type { ListingWrite, StaffListing } from '@uplink/contracts';
import type { DefaultValues, FieldValues } from 'react-hook-form';

/** How one editor tab reads and writes its part of the house. */
export type FormSlice<Values extends FieldValues> = {
  /** The parts of the house this tab edits, as paths in `ListingWrite` (`facts`, `title`). */
  readonly fields: readonly string[];
  readonly toValues: (listing: StaffListing) => DefaultValues<Values>;
  /** The whole house as it would be saved; text that is not a number comes back as NaN. */
  readonly toWrite: (values: Values, base: ListingWrite) => ListingWrite;
};
