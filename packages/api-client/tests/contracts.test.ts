import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { createHttpApi } from '../src/http/index.ts';
import { createSampleApi, createSampleStaffAuth, SAMPLE_STAFF_AUTH } from '../src/sample/index.ts';
import {
  describeStaffAreasContract,
  describeStaffAuthContract,
  describeStaffSettingsContract,
} from '../src/testing/index.ts';
import { sampleServer } from './support/sample-server.ts';

const now = () => SAMPLE_EPOCH;
const member = { ...SAMPLE_STAFF_AUTH, nextCode: () => SAMPLE_STAFF_AUTH.code };

const sample = () => ({
  staff: createSampleApi({ now }).staff,
  auth: createSampleStaffAuth({ now }),
});

/** The HTTP adapter against a stand-in API that answers from a fresh sample. */
const overHttp = () =>
  createHttpApi({ baseUrl: 'https://api.test', fetch: sampleServer(sample()) });

describeStaffAreasContract('sample', () => Promise.resolve(sample().staff));
describeStaffSettingsContract('sample', () => Promise.resolve(sample().staff));
describeStaffAuthContract('sample', () => Promise.resolve({ auth: sample().auth, member }));

describeStaffAreasContract('http on a stand-in API', () => Promise.resolve(overHttp().staff));
describeStaffSettingsContract('http on a stand-in API', () => Promise.resolve(overHttp().staff));
describeStaffAuthContract('http on a stand-in API', () =>
  Promise.resolve({ auth: overHttp().auth, member }),
);
