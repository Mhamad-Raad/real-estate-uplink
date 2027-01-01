import { createHttpApi } from '@uplink/api-client/http';
import { createSampleApi } from '@uplink/api-client/sample';
import { sampleListingId } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { withRealStaff } from './real-staff';

const HOUSE = sampleListingId(1);
const FILE = '00000000-0000-7000-8000-000000000001';
const STORAGE = 'https://storage.example.com/part';

describe('files of a real house', () => {
  it('go to the API and its storage, never to the samples', async () => {
    const asked: string[] = [];
    const answer = (input: string, { method }: RequestInit) => {
      asked.push(`${method ?? ''} ${input}`);
      return Promise.resolve(new Response(null, { status: 403 }));
    };
    const http = createHttpApi({ baseUrl: '', fetch: answer, storageFetch: answer });
    const { staff } = withRealStaff(createSampleApi(), http);
    const sent = { contentType: 'image/jpeg', bytes: 1 } as const;
    await Promise.allSettled([
      staff.listListingMedia(HOUSE),
      staff.startMediaUpload(HOUSE, { kind: 'photo', ...sent }),
      staff.startAgreementUpload(HOUSE, sent),
      staff.renewUploadLinks(FILE),
      staff.sendUploadPart(STORAGE, new Blob(['a'])),
      staff.completeUpload(FILE),
      staff.retryMedia(FILE),
      staff.removeMedia(FILE),
      staff.readDocument(FILE),
    ]);
    expect(asked.sort()).toEqual(
      [
        `GET /v1/staff/listings/${HOUSE}/media`,
        `POST /v1/staff/listings/${HOUSE}/media/uploads`,
        `POST /v1/staff/listings/${HOUSE}/agreement/uploads`,
        `POST /v1/staff/media/${FILE}/links`,
        `PUT ${STORAGE}`,
        `POST /v1/staff/media/${FILE}/complete`,
        `POST /v1/staff/media/${FILE}/retry`,
        `DELETE /v1/staff/media/${FILE}`,
        `GET /v1/staff/media/${FILE}/document`,
      ].sort(),
    );
  });
});
