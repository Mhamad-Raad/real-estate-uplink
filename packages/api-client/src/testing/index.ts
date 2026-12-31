// Contract suites every adapter runs: the sample adapter here, the HTTP adapter against the API
// in `apps/api`. They use Vitest.
export {
  type AreasApi,
  type AreasContractSetup,
  describeStaffAreasContract,
} from './areas-contract.ts';
export {
  type AuthContractMember,
  type AuthContractSetup,
  describeStaffAuthContract,
} from './auth-contract.ts';
export { expectFailure, failureOf } from './expect-error.ts';
export {
  describeStaffListingsContract,
  type ListingsApi,
  type ListingsContractSetup,
  type ListingsContractWorld,
} from './listings-contract.ts';
export {
  describeStaffMediaContract,
  type MediaApi,
  type MediaContractSetup,
  type MediaContractWorld,
  sendAgreement,
} from './media-contract.ts';
export {
  describePublicListingsContract,
  type PublicListingsApi,
  type PublicListingsContractSetup,
  type PublicListingsContractWorld,
} from './public-listings-contract.ts';
export {
  describeStaffToursContract,
  type ToursApi,
  type ToursContractSetup,
  type ToursContractWorld,
} from './tours-contract.ts';
export {
  describeStaffSettingsContract,
  type SettingsApi,
  type SettingsContractSetup,
} from './settings-contract.ts';
