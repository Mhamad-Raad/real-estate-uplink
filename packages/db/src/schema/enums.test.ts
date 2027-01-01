import * as contracts from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import * as enums from './enums.ts';

const SHARED = [
  [enums.staffRole, contracts.staffRoleSchema],
  [enums.listingStatus, contracts.listingStatusSchema],
  [enums.propertyType, contracts.propertyTypeSchema],
  [enums.dealType, contracts.dealSchema],
  [enums.paymentType, contracts.paymentSchema],
  [enums.currency, contracts.currencySchema],
  [enums.rentPeriod, contracts.rentPeriodSchema],
  [enums.locationPrecision, contracts.locationPrecisionSchema],
  [enums.deedType, contracts.deedTypeSchema],
  [enums.featureCode, contracts.featureCodeSchema],
  [enums.tourStatus, contracts.tourStatusSchema],
  [enums.tourImportStatus, contracts.tourImportStatusSchema],
  [enums.submissionStatus, contracts.submissionStatusSchema],
  [enums.leadChannel, contracts.leadChannelSchema],
  [enums.leadStatus, contracts.leadStatusSchema],
  [enums.preferredTime, contracts.preferredTimeSchema],
  [enums.locale, contracts.localeSchema],
  [enums.homeSectionType, contracts.homeSectionTypeSchema],
  [enums.homeSectionLayout, contracts.homeSectionLayoutSchema],
  [enums.areaKind, contracts.areaKindSchema],
  [enums.mediaKind, contracts.mediaKindSchema],
  [enums.mediaStatus, contracts.mediaStatusSchema],
  [enums.mediaFailure, contracts.mediaFailureSchema],
] as const;

describe('database enums', () => {
  it.each(SHARED.map(([column, schema]) => [column.enumName, column, schema] as const))(
    '%s has exactly the contract values, in order',
    (_name, column, schema) => {
      expect(column.enumValues).toEqual(schema.options);
    },
  );

  it('covers every enum the schema defines that the apps also use', () => {
    const shared = new Set<unknown>(SHARED.map(([column]) => column));
    const serverOnly = ['listing_price_field', 'event_type'];
    const unchecked = Object.values(enums)
      .filter((value) => !shared.has(value))
      .map((value) => value.enumName);
    expect(unchecked.sort()).toEqual(serverOnly.sort());
  });
});
