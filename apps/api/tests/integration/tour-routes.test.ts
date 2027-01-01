import { TOUR_SAVE_MAX_BODY_BYTES } from '@uplink/contracts';
import { FIXTURE_XML } from '@uplink/pano2vr/testing';
import { afterAll, describe, expect, it } from 'vitest';
import { addHouse } from '../support/media-database.ts';
import { mediaRowsOnly } from '../support/media-rows.ts';
import { errorOf, routeDatabase } from '../support/route-database.ts';

const env = await routeDatabase('tour_routes', {
  filesOf: (db) => Promise.resolve(mediaRowsOnly(db)),
});
afterAll(env.close);

const KIB = 1024;
const nowhere = '00000000-0000-7000-8000-0000000000ff';

const codeOf = async (res: Response) => (await errorOf(res)).code;
const post = (path: string, body: unknown, as = 'owner') => env.send('POST', path, as, body);

describe('the size of tour writes', () => {
  it('takes a pano.xml larger than other writes may be', async () => {
    const id = await addHouse(env.db);
    const panoXml = `${FIXTURE_XML}<!-- ${'x'.repeat(200 * KIB)} -->`;
    const res = await post(`/v1/staff/listings/${id}/tour/imports`, { panoXml });
    expect(res.status).toBe(200);
  });

  it('refuses one over the limit, and a large body on any other tour route', async () => {
    const id = await addHouse(env.db);
    const house = `/v1/staff/listings/${id}/tour`;
    const large = { panoXml: 'x'.repeat(4 * KIB * KIB) };
    expect((await post(`${house}/imports`, large)).status).toBe(413);
    const text = 'x'.repeat(100 * KIB);
    expect((await post(`${house}/status`, { text })).status).toBe(413);
    // Read, and refused for what it is.
    expect((await env.send('PUT', house, 'owner', { text })).status).toBe(400);
    const tooLarge = { text: 'x'.repeat(TOUR_SAVE_MAX_BODY_BYTES) };
    expect((await env.send('PUT', house, 'owner', tooLarge)).status).toBe(413);
  });
});

describe('the tour routes', () => {
  it('need a signed-in member', async () => {
    const id = await addHouse(env.db);
    expect((await env.send('GET', `/v1/staff/listings/${id}/tour`)).status).toBe(401);
  });

  it('answer null for a house without a tour, and 404 for no house', async () => {
    const id = await addHouse(env.db);
    for (const path of ['tour', 'tour/import']) {
      const res = await env.send('GET', `/v1/staff/listings/${id}/${path}`, 'viewer');
      expect([res.status, await res.json()]).toEqual([200, null]);
      const none = await env.send('GET', `/v1/staff/listings/${nowhere}/${path}`, 'viewer');
      expect(await codeOf(none)).toBe('NOT_FOUND');
    }
  });

  it('answer 404 for an import that is not there', async () => {
    const at = `/v1/staff/tour-imports/${nowhere}`;
    expect(await codeOf(await post(`${at}/cancel`, {}))).toBe('NOT_FOUND');
    expect(await codeOf(await post(`${at}/rooms/${nowhere}/upload`, { bytes: 1 }))).toBe(
      'NOT_FOUND',
    );
  });

  it('answer 404 to customers for a house without a published tour', async () => {
    const res = await env.send('GET', '/v1/public/listings/UPL-0001/tour?locale=en');
    expect(res.status).toBe(404);
    expect((await env.send('GET', '/v1/public/listings/UPL-0001/tour')).status).toBe(400);
  });
});
