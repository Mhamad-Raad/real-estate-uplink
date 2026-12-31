import {
  type MediaUpload,
  type StaffListing,
  staffTourSchema,
  type StaffTour,
  type TourImportPlan,
  type TourRuleCode,
  tourImportPlanSchema,
  tourSchema,
} from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import type { PublicApi, StaffApi, StaffTourImportApi } from '../port.ts';
import { expectFailure } from './expect-error.ts';

export type ToursApi = StaffTourImportApi &
  Pick<
    StaffApi,
    'getTour' | 'saveTour' | 'changeTourStatus' | 'getListing' | 'sendUploadPart' | 'completeUpload'
  >;

export type ToursContractWorld = {
  readonly owner: ToursApi;
  /** Builds tours, but does not decide what customers see. */
  readonly agent: ToursApi;
  /** Reads only. */
  readonly viewer: ToursApi;
  readonly customer: Pick<PublicApi, 'getTour'>;
  /** A house customers see, without a tour. */
  readonly house: () => Promise<StaffListing>;
  /** A small made-up `pano.xml`: two rooms or more, each reached by a door. */
  readonly folder: string;
  /** A tour file of another folder. */
  readonly otherFolder: string;
  /** The room pack of a room with these files. */
  readonly pack: (paths: readonly string[]) => Promise<Blob>;
  /** Has the worker process this file, where a test must run it by hand. */
  readonly settle: (mediaId: string) => Promise<void>;
};

export type ToursContractSetup = () => Promise<ToursContractWorld>;

const expectRule = async (call: Promise<unknown>, rule: TourRuleCode) => {
  const { details } = await expectFailure(call, 'VALIDATION_FAILED');
  expect(details?.rule).toBe(rule);
};

const sendParts = async (staff: ToursApi, { media, partSize, parts }: MediaUpload, pack: Blob) => {
  for (const { number, url } of parts) {
    const from = (number - 1) * partSize;
    await staff.sendUploadPart(url, pack.slice(from, from + partSize));
  }
  await staff.completeUpload(media.id);
};

const sendRooms = async (world: ToursContractWorld, plan: TourImportPlan) => {
  const { agent, pack, settle } = world;
  for (const { roomId, paths } of plan.files) {
    const file = await pack(paths);
    const upload = await agent.startTourRoomUpload(plan.import.id, roomId, { bytes: file.size });
    await sendParts(agent, upload, file);
    await settle(upload.media.id);
  }
};

/** Asks until the import has ended, as the tour page does. */
const whenEnded = async ({ agent }: ToursContractWorld, listingId: string) => {
  for (let look = 0; look < 5; look += 1) {
    const tourImport = await agent.getTourImport(listingId);
    if (tourImport !== null && tourImport.status !== 'running') return tourImport;
  }
  throw new Error('The import never ended');
};

const draftOf = async (staff: ToursApi, listingId: string): Promise<StaffTour> => {
  const tour = await staff.getTour(listingId);
  if (tour === null) throw new Error('The house has no tour');
  return staffTourSchema.parse(tour);
};

/** Sends a whole folder to the house and gives the draft it became. */
const importTour = async (world: ToursContractWorld, listingId: string, folder = world.folder) => {
  const plan = await world.agent.startTourImport(listingId, { panoXml: folder });
  await sendRooms(world, plan);
  expect(await whenEnded(world, listingId)).toMatchObject({ status: 'finished', rooms: [] });
  return draftOf(world.agent, listingId);
};

const writeOf = ({ startSceneId, scenes }: StaffTour) => ({ startSceneId, scenes });
const renamed = (tour: StaffTour, name: string) => ({
  ...writeOf(tour),
  scenes: tour.scenes.map((scene, index) =>
    index === 0 ? { ...scene, name: { ckb: name, en: name } } : scene,
  ),
});
const publish = (staff: ToursApi, { listingId, version }: StaffTour) =>
  staff.changeTourStatus(listingId, { version, status: 'published' });

const describeImports = (setup: ToursContractSetup) => {
  it('builds a draft from a folder, which customers do not see', async () => {
    const world = await setup();
    const { id, code } = await world.house();
    expect(await world.agent.getTourImport(id)).toBeNull();
    expect(await world.agent.getTour(id)).toBeNull();
    const plan = await world.agent.startTourImport(id, { panoXml: world.folder });
    expect(tourImportPlanSchema.parse(plan)).toEqual(plan);
    expect(plan.files.map(({ roomId }) => roomId)).toEqual(plan.import.rooms.map((r) => r.id));
    expect(plan.import.rooms.every(({ status }) => status === 'waiting')).toBe(true);
    await sendRooms(world, plan);
    expect((await whenEnded(world, id)).status).toBe('finished');
    const tour = await draftOf(world.agent, id);
    expect(tour).toMatchObject({ status: 'draft', hasUnpublishedChanges: false, version: 1 });
    expect(tour.scenes.map(({ name }) => name)).toEqual(plan.import.rooms.map((r) => r.name));
    expect((await world.agent.getListing(id)).tourId).toBe(tour.id);
    await expectFailure(world.customer.getTour(code, 'en'), 'NOT_FOUND');
  });

  it('goes on with the same folder, and refuses another one until it is cancelled', async () => {
    const world = await setup();
    const { id } = await world.house();
    const plan = await world.agent.startTourImport(id, { panoXml: world.folder });
    const [room] = plan.files;
    if (room === undefined) throw new Error('No rooms');
    const { media } = await world.agent.startTourRoomUpload(plan.import.id, room.roomId, {
      bytes: 100,
    });
    const again = await world.agent.startTourImport(id, { panoXml: world.folder });
    expect(again.import.id).toBe(plan.import.id);
    expect(again.files).toEqual(plan.files);
    expect(again.import.rooms[0]).toMatchObject({ status: 'uploading', mediaId: media.id });
    await expectRule(
      world.agent.startTourImport(id, { panoXml: world.otherFolder }),
      'import_running',
    );
    const cancelled = await world.agent.cancelTourImport(plan.import.id);
    expect(cancelled).toMatchObject({ status: 'cancelled', rooms: [] });
    await expectRule(world.agent.cancelTourImport(plan.import.id), 'import_ended');
    const other = await world.agent.startTourImport(id, { panoXml: world.otherFolder });
    expect(other.import.id).not.toBe(plan.import.id);
  });
};

const describeRefusedImports = (setup: ToursContractSetup) => {
  it('takes an unfinished room again, but not one that arrived', async () => {
    const world = await setup();
    const { id } = await world.house();
    const plan = await world.agent.startTourImport(id, { panoXml: world.folder });
    const [room] = plan.files;
    if (room === undefined) throw new Error('No rooms');
    const file = await world.pack(room.paths);
    const send = () =>
      world.agent.startTourRoomUpload(plan.import.id, room.roomId, { bytes: file.size });
    const first = await send();
    const second = await send();
    expect(second.media.id).not.toBe(first.media.id);
    await sendParts(world.agent, second, file);
    await expectRule(send(), 'room_already_sent');
  });

  it('refuses a file that is no tour', async () => {
    const { agent, house } = await setup();
    const { id } = await house();
    await expectRule(agent.startTourImport(id, { panoXml: '<html></html>' }), 'pano_xml_invalid');
    expect(await agent.getTourImport(id)).toBeNull();
  });
};

const describePublishing = (setup: ToursContractSetup) => {
  it('shows customers what was published while the draft moves on', async () => {
    const world = await setup();
    const { id, code } = await world.house();
    const published = await publish(world.owner, await importTour(world, id));
    expect(published).toMatchObject({ status: 'published', hasUnpublishedChanges: false });
    const live = await world.customer.getTour(code, 'en');
    expect(tourSchema.parse(live)).toEqual(live);

    const saved = await world.agent.saveTour(id, {
      version: published.version,
      tour: renamed(published, 'The new name'),
    });
    expect(saved).toMatchObject({ status: 'published', hasUnpublishedChanges: true });
    expect(await world.customer.getTour(code, 'en')).toEqual(live);
    const replaced = await importTour(world, id);
    expect(replaced).toMatchObject({ status: 'published', hasUnpublishedChanges: true });
    expect(replaced.scenes[0]?.name.en).toBe('The new name');
    expect(await world.customer.getTour(code, 'en')).toEqual(live);

    await publish(world.owner, replaced);
    const next = await world.customer.getTour(code, 'en');
    expect(next.scenes[0]?.name).toBe('The new name');
  });

  it('hides a tour and shows it again', async () => {
    const world = await setup();
    const { id, code } = await world.house();
    const { version } = await publish(world.owner, await importTour(world, id));
    const hidden = await world.owner.changeTourStatus(id, { version, status: 'draft' });
    expect(hidden).toMatchObject({ status: 'draft', hasUnpublishedChanges: false });
    await expectFailure(world.customer.getTour(code, 'en'), 'NOT_FOUND');
    await publish(world.owner, hidden);
    expect((await world.customer.getTour(code, 'ckb')).scenes).toHaveLength(hidden.scenes.length);
  });
};

const describeCutOffRooms = (setup: ToursContractSetup) => {
  it('saves a draft with rooms no door leads to, but does not publish it', async () => {
    const world = await setup();
    const { id, code } = await world.house();
    const published = await publish(world.owner, await importTour(world, id));
    const live = await world.customer.getTour(code, 'en');
    const cutOff = {
      ...writeOf(published),
      scenes: published.scenes.map((scene) => ({ ...scene, links: [] })),
    };
    const { version } = published;
    const saved = await world.agent.saveTour(id, { version, tour: cutOff });
    expect(staffTourSchema.parse(saved).scenes.every(({ links }) => links.length === 0)).toBe(true);
    expect(saved).toMatchObject({ status: 'published', hasUnpublishedChanges: true });
    await expectRule(publish(world.owner, saved), 'tour_not_walkable');
    expect(await world.customer.getTour(code, 'en')).toEqual(live);
    expect(await world.agent.getTour(id)).toEqual(saved);

    const hidden = await world.owner.changeTourStatus(id, {
      version: saved.version,
      status: 'draft',
    });
    await expectRule(publish(world.owner, hidden), 'tour_not_walkable');
    await expectFailure(world.customer.getTour(code, 'en'), 'NOT_FOUND');
  });
};

const describeRefusedEdits = (setup: ToursContractSetup) => {
  it('refuses old versions, unknown rooms and doors to nowhere', async () => {
    const world = await setup();
    const { id } = await world.house();
    const tour = await importTour(world, id);
    const { version } = tour;
    await world.agent.saveTour(id, { version, tour: writeOf(tour) });
    await expectFailure(
      world.agent.saveTour(id, { version, tour: writeOf(tour) }),
      'VERSION_CONFLICT',
    );
    await expectFailure(publish(world.owner, tour), 'VERSION_CONFLICT');
    const [scene] = tour.scenes;
    if (scene === undefined) throw new Error('No rooms');
    const unknown = { startSceneId: 'attic', scenes: [{ ...scene, id: 'attic', links: [] }] };
    await expectRule(
      world.agent.saveTour(id, { version: version + 1, tour: unknown }),
      'room_unknown',
    );
    const door = { yaw: 0, pitch: 0, to: 'attic' };
    const nowhere = { ...writeOf(tour), scenes: [{ ...scene, links: [door] }] };
    await expectFailure(
      world.agent.saveTour(id, { version: version + 1, tour: nowhere }),
      'VALIDATION_FAILED',
    );
  });

  it('lets an agent build but not publish, and a viewer only look', async () => {
    const world = await setup();
    const { id } = await world.house();
    const tour = await importTour(world, id);
    const { version } = tour;
    await expectFailure(publish(world.agent, tour), 'FORBIDDEN');
    expect(await world.viewer.getTour(id)).toEqual(tour);
    expect((await world.viewer.getTourImport(id))?.status).toBe('finished');
    await expectFailure(world.viewer.saveTour(id, { version, tour: writeOf(tour) }), 'FORBIDDEN');
    await expectFailure(world.viewer.startTourImport(id, { panoXml: world.folder }), 'FORBIDDEN');
    await expectFailure(publish(world.viewer, tour), 'FORBIDDEN');
  });
};

/** What every adapter does with tours: imports, the draft, and what customers see of it. */
export const describeStaffToursContract = (name: string, setup: ToursContractSetup) => {
  describe(`staff tours: ${name}`, () => {
    describeImports(setup);
    describeRefusedImports(setup);
    describePublishing(setup);
    describeCutOffRooms(setup);
    describeRefusedEdits(setup);
  });
};
