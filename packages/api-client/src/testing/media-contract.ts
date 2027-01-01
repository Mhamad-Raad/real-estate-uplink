import {
  type MediaUploadLinks,
  mediaUploadLinksSchema,
  mediaUploadSchema,
  type StaffListing,
  staffMediaSchema,
} from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import type { StaffApi, StaffMediaApi } from '../port.ts';
import { expectFailure } from './expect-error.ts';

export type MediaApi = StaffMediaApi & Pick<StaffApi, 'getListing'>;

export type MediaContractWorld = {
  /** Signed in as an owner. */
  readonly staff: MediaApi;
  /** Signed in as a viewer, who sees no agreement and sends nothing. */
  readonly viewer: MediaApi;
  /** A new draft house without files, for the owner. */
  readonly house: () => Promise<StaffListing>;
  /** A house both members see, with an agreement. */
  readonly houseWithAgreement: () => Promise<StaffListing>;
  /** A small real JPEG. */
  readonly photo: () => Promise<Blob>;
  /** A small real PDF. */
  readonly document: () => Promise<Blob>;
  /** Has the worker process this file, where a test must run it by hand. */
  readonly settle: (mediaId: string) => Promise<void>;
};

export type MediaContractSetup = () => Promise<MediaContractWorld>;

const photoRequest = (file: Blob) =>
  ({ kind: 'photo', contentType: 'image/jpeg', bytes: file.size }) as const;

const sendAll = async (
  staff: MediaApi,
  { partSize, parts }: Pick<MediaUploadLinks, 'partSize' | 'parts'>,
  file: Blob,
) => {
  for (const { number, url } of parts) {
    const from = (number - 1) * partSize;
    await staff.sendUploadPart(url, file.slice(from, from + partSize));
  }
};

/** Asks until the file is no longer being processed, as the photos tab does. */
const whenDone = async ({ staff, settle }: MediaContractWorld, listingId: string, id: string) => {
  await settle(id);
  for (let look = 0; look < 5; look += 1) {
    const files = await staff.listListingMedia(listingId);
    const file = files.find((media) => media.id === id);
    if (file !== undefined && file.status !== 'processing') return staffMediaSchema.parse(file);
  }
  throw new Error('The file was never done');
};

/** Sends a photo to the house, up to the point where the worker has it. */
const sendPhoto = async ({ staff, photo }: MediaContractWorld, listingId: string) => {
  const file = await photo();
  const upload = await staff.startMediaUpload(listingId, photoRequest(file));
  expect(mediaUploadSchema.parse(upload).media).toMatchObject({
    kind: 'photo',
    status: 'uploading',
    bytes: file.size,
  });
  await sendAll(staff, upload, file);
  expect(await staff.completeUpload(upload.media.id)).toMatchObject({ status: 'processing' });
  return upload.media.id;
};

/** Sends the agreement of a house until it is the house's own. */
export const sendAgreement = async (world: MediaContractWorld, listingId: string) => {
  const { staff } = world;
  const file = await world.document();
  const request = { contentType: 'application/pdf', bytes: file.size } as const;
  const upload = await staff.startAgreementUpload(listingId, request);
  await sendAll(staff, upload, file);
  await staff.completeUpload(upload.media.id);
  return { file, ready: await whenDone(world, listingId, upload.media.id) };
};

const addsAPhoto = async (setup: MediaContractSetup) => {
  const world = await setup();
  const house = await world.house();
  const mediaId = await sendPhoto(world, house.id);
  expect((await world.staff.getListing(house.id)).photos).toEqual([]);
  const ready = await whenDone(world, house.id, mediaId);
  expect(ready).toMatchObject({ status: 'ready', failure: null });
  const after = await world.staff.getListing(house.id);
  expect(after.photos.map(({ id }) => id)).toEqual([mediaId]);
  expect(after.version).toBeGreaterThan(house.version);
};

const goesOnWhereItStopped = async (setup: MediaContractSetup) => {
  const { staff, house, photo } = await setup();
  const file = await photo();
  const { media } = await staff.startMediaUpload((await house()).id, photoRequest(file));
  const early = await expectFailure(staff.completeUpload(media.id), 'VALIDATION_FAILED');
  expect(early.details?.rule).toBe('upload_incomplete');
  const links = mediaUploadLinksSchema.parse(await staff.renewUploadLinks(media.id));
  expect(links.parts.map(({ number }) => number)).toEqual([1]);
  let sent = 0;
  await staff.sendUploadPart(links.parts[0]?.url ?? '', file, {
    onProgress: (bytes) => {
      sent = bytes;
    },
  });
  expect(sent).toBe(file.size);
  expect((await staff.renewUploadLinks(media.id)).parts).toEqual([]);
  await staff.completeUpload(media.id);
  const again = await expectFailure(staff.completeUpload(media.id), 'VALIDATION_FAILED');
  expect(again.details?.rule).toBe('not_uploading');
};

const removesFiles = async (setup: MediaContractSetup) => {
  const world = await setup();
  const { staff } = world;
  const { id } = await world.house();
  const { media } = await staff.startMediaUpload(id, photoRequest(await world.photo()));
  await staff.removeMedia(media.id);
  await expectFailure(staff.completeUpload(media.id), 'NOT_FOUND');
  const photoId = await sendPhoto(world, id);
  await whenDone(world, id, photoId);
  await staff.removeMedia(photoId);
  expect((await staff.getListing(id)).photos).toEqual([]);
  expect(await staff.listListingMedia(id)).toEqual([]);
};

const takesAnAgreement = async (setup: MediaContractSetup) => {
  const world = await setup();
  const { staff } = world;
  const { id } = await world.house();
  const { file, ready } = await sendAgreement(world, id);
  expect(ready).toMatchObject({ kind: 'document', status: 'ready', variants: [] });
  expect((await staff.getListing(id)).ownerAgreementMediaId).toBe(ready.id);
  const opened = await staff.readDocument(ready.id);
  expect(opened.type).toBe('application/pdf');
  expect(await opened.text()).toBe(await file.text());
  const refused = await expectFailure(staff.removeMedia(ready.id), 'VALIDATION_FAILED');
  expect(refused.details?.rule).toBe('agreement_in_use');
};

const keepsTheAgreementPrivate = async (setup: MediaContractSetup) => {
  const { viewer, houseWithAgreement } = await setup();
  const { id, ownerAgreementMediaId } = await houseWithAgreement();
  const kinds = (await viewer.listListingMedia(id)).map(({ kind }) => kind);
  expect(kinds).not.toContain('document');
  await expectFailure(viewer.readDocument(ownerAgreementMediaId ?? ''), 'FORBIDDEN');
  const request = { contentType: 'application/pdf', bytes: 10 } as const;
  await expectFailure(viewer.startAgreementUpload(id, request), 'FORBIDDEN');
  const photo = { kind: 'photo', contentType: 'image/jpeg', bytes: 10 } as const;
  await expectFailure(viewer.startMediaUpload(id, photo), 'FORBIDDEN');
};

const refusesWrongFiles = async (setup: MediaContractSetup) => {
  const { staff, house } = await setup();
  const { id } = await house();
  const refused = async (contentType: 'application/pdf' | 'image/jpeg', bytes: number) => {
    const call = staff.startMediaUpload(id, { kind: 'photo', contentType, bytes });
    return (await expectFailure(call, 'VALIDATION_FAILED')).details?.rule;
  };
  expect(await refused('application/pdf', 10)).toBe('type_not_allowed');
  expect(await refused('image/jpeg', 41 * 1024 * 1024)).toBe('file_too_large');
  expect(await staff.listListingMedia(id)).toEqual([]);
};

/** What every adapter must do with the files of a house. */
export const describeStaffMediaContract = (name: string, setup: MediaContractSetup) => {
  describe(`${name}: files of a house`, () => {
    it('sends a photo, processes it and adds it to the house', () => addsAPhoto(setup));
    it('goes on with the missing parts, and finishes once', () => goesOnWhereItStopped(setup));
    it('removes a file being sent and a ready one', () => removesFiles(setup));
    it('takes an agreement, and gives it back', () => takesAnAgreement(setup));
    it('keeps the agreement from a viewer, who sends nothing', () =>
      keepsTheAgreementPrivate(setup));
    it('refuses wrong files, and keeps nothing', () => refusesWrongFiles(setup));
  });
};
