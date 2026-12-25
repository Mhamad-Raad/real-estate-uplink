/** The code customers see and say on the phone, as in UPL-0123. */
export const LISTING_CODE_PATTERN = /^UPL-\d{4,6}$/;

/** Six digits at most, so codes stay short enough to say on the phone. */
export const MAX_LISTING_NUMBER = 999_999;

/** A listing's number from the code sequence, written as its code: 1 becomes UPL-0001. */
export const listingCodeOf = (number: number): string => {
  if (!Number.isSafeInteger(number) || number < 1 || number > MAX_LISTING_NUMBER) {
    throw new RangeError(`No listing code for number ${String(number)}`);
  }
  return `UPL-${String(number).padStart(4, '0')}`;
};

export const isListingCode = (code: string) => LISTING_CODE_PATTERN.test(code);
