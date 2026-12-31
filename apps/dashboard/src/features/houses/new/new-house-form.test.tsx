import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  createQueryClient,
  type StaffAuthApi,
  UplinkApiError,
  UplinkApiProvider,
} from '@uplink/api-client';
import { createSampleApi, createSampleStaffAuth, type SampleApi } from '@uplink/api-client/sample';
import type { ApiErrorCode, SignedInStaff, StaffRole } from '@uplink/contracts';
import { sampleAreaId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import { memberAs } from '../testing';
import { mapStart } from './map-start';
import { NewHouseForm } from './new-house-form';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

// jsdom has no WebGL; the typed position is what these tests use.
vi.mock('../editor/tabs/location-map', () => ({ LocationMap: () => null }));

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  },
);
// jsdom does not scroll or capture pointers; the select's list needs both.
Element.prototype.scrollIntoView = vi.fn();
Element.prototype.hasPointerCapture = () => false;

const OTHER = { ...memberAs('agent'), id: '00000000-0000-7000-8000-0000000000bb' };

/** Who the browser is signed in as; `as` changes it, as another tab can. */
const sessionOf = (first: SignedInStaff | null) => {
  let staff = first;
  const getSession = vi.fn<StaffAuthApi['getSession']>(() =>
    Promise.resolve(
      staff && { staff, twoFactorSetupRequired: false, expiresAt: '2027-01-30T00:00:00.000Z' },
    ),
  );
  const as = (next: SignedInStaff | null) => {
    staff = next;
  };
  return { auth: { ...createSampleStaffAuth(), getSession }, getSession, as };
};

const show = (api: SampleApi, role: StaffRole = 'agent', session = sessionOf(memberAs(role))) =>
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <StaffRoleProvider staff={memberAs(role)}>
        <UplinkApiProvider api={api} queryClient={createQueryClient()}>
          <StaffAuthProvider auth={session.auth}>
            <NewHouseForm />
          </StaffAuthProvider>
        </UplinkApiProvider>
      </StaffRoleProvider>
    </TranslatorProvider>,
  );

const type = (name: string, value: string, index = 0) => {
  const field = screen.getAllByRole('textbox', { name })[index];
  if (field === undefined) throw new Error(`No field ${name}`);
  fireEvent.change(field, { target: { value } });
};

const pickArea = async () => {
  const area = await screen.findByRole('combobox', { name: 'Area' });
  fireEvent.keyDown(area, { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: /Sarchnar/ }));
};

const fillIn = async () => {
  await pickArea();
  type('Built area (m²)', '250');
  type('Bedrooms', '4');
  type('Bathrooms', '3');
  type('Owner name', 'Sample Owner');
  type('Owner mobile number', '0750 000 0990');
  type('Official price', '150000');
  type('Price through us', '145000');
  type('Latitude', '35.5745');
  type('Longitude', '45.3905');
  type('Title', 'خانووی نوێ');
  type('Description', 'خانوویەکی نوێ.');
};

const add = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Add the house' }));
};
const tryAgain = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
};
const startOver = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'It is not there, add it' }));
};
const api = () => createSampleApi({ now: () => SAMPLE_EPOCH });

const UNKNOWN = /We do not know yet if the house was added/;
const CHECK_FIRST = /Look for it on the Houses page first/;

const areFieldsOff = () =>
  screen.getByRole('textbox', { name: 'Owner name', hidden: true }).matches(':disabled, [inert] *');

const countOf = async (sample: SampleApi) =>
  (await sample.staff.listListings({}, { limit: 50 })).items.length;

/** The API adds the house, but its first answers never come back. */
const loseAnswers = (sample: SampleApi, times: number) => {
  const real = sample.staff.createListing.bind(sample.staff);
  const create = vi.spyOn(sample.staff, 'createListing');
  for (let lost = 0; lost < times; lost += 1) {
    create.mockImplementationOnce(async (...sent) => {
      await real(...sent);
      throw new UplinkApiError('NETWORK', 'No answer');
    });
  }
  return create;
};

const failOnce = (sample: SampleApi, code: ApiErrorCode) =>
  vi.spyOn(sample.staff, 'createListing').mockRejectedValueOnce(new UplinkApiError(code, code));

describe('the new house form', () => {
  beforeEach(() => {
    push.mockReset();
  });

  it('names every missing field, starts at the top and sends nothing', async () => {
    const sample = api();
    const create = vi.spyOn(sample.staff, 'createListing');
    show(sample);
    add();
    await waitFor(() => {
      expect(screen.getAllByText('This field is needed.').length).toBeGreaterThanOrEqual(9);
    });
    expect(screen.queryByText('Enter a number.')).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it('adds a draft with everything typed and opens it', async () => {
    const sample = api();
    show(sample);
    await fillIn();
    add();
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith('/houses/UPL-0021');
    });
    const [house] = (await sample.staff.listListings({ code: 'UPL-0021' }, {})).items;
    expect(house).toMatchObject({
      status: 'draft',
      areaId: sampleAreaId('sarchnar'),
      price: { currency: 'USD', official: 15_000_000, ours: 14_500_000 },
      facts: { bedrooms: 4, bathrooms: 3, sizeM2: 250 },
      location: { lat: 35.5745, lng: 45.3905 },
      locationPrecision: 'approximate',
      title: { ckb: 'خانووی نوێ' },
      owner: { name: 'Sample Owner', phone: '+9647500000990' },
    });
  });

  it('sends one house for two quick presses', async () => {
    const sample = api();
    const create = vi.spyOn(sample.staff, 'createListing');
    show(sample);
    await fillIn();
    add();
    add();
    await waitFor(() => {
      expect(push).toHaveBeenCalled();
    });
    expect(create).toHaveBeenCalledOnce();
  });

  it('adds the house again once the cause of a refusal is fixed', async () => {
    const sample = api();
    const archive = async (archived: boolean) => {
      const area = (await sample.staff.listAreas({})).find(
        ({ id }) => id === sampleAreaId('sarchnar'),
      );
      if (!area) throw new Error('The samples have no Sarchnar');
      await sample.staff.setAreaArchived(area.id, { version: area.version, archived });
    };
    show(sample);
    await fillIn();
    await archive(true);
    add();
    expect(await screen.findByText('That area is archived. Pick another one.')).toBeTruthy();
    await archive(false);
    add();
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith('/houses/UPL-0021');
    });
  });

  it('adds one house when several answers in a row were lost, sending the same each time', async () => {
    const sample = api();
    const create = loseAnswers(sample, 3);
    show(sample);
    await fillIn();
    const before = await countOf(sample);
    add();
    expect(await screen.findByText(UNKNOWN)).toBeTruthy();
    for (const calls of [2, 3]) {
      await tryAgain();
      await waitFor(() => {
        expect(create).toHaveBeenCalledTimes(calls);
      });
      expect(await screen.findByText(UNKNOWN)).toBeTruthy();
    }
    expect(push).not.toHaveBeenCalled();
    await tryAgain();
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith('/houses/UPL-0021');
    });
    const [first, ...again] = create.mock.calls;
    for (const sent of again) expect(sent).toEqual(first);
    expect(await countOf(sample)).toBe(before + 1);
  });

  it('switches the fields off while the result is unknown, and on again after a refusal', async () => {
    const sample = api();
    const create = failOnce(sample, 'INTERNAL');
    show(sample);
    await fillIn();
    add();
    expect(await screen.findByText(UNKNOWN)).toBeTruthy();
    expect(areFieldsOff()).toBe(true);
    // A pause or an ended session says nothing about the house sent before it.
    for (const code of ['RATE_LIMITED', 'UNAUTHENTICATED'] as const) {
      create.mockRejectedValueOnce(new UplinkApiError(code, code));
      const { length } = create.mock.calls;
      await tryAgain();
      await waitFor(() => {
        expect(create).toHaveBeenCalledTimes(length + 1);
      });
      expect(await screen.findByText(UNKNOWN)).toBeTruthy();
      expect(areFieldsOff()).toBe(true);
    }
    const details = { rule: 'area_archived' };
    create.mockRejectedValueOnce(new UplinkApiError('VALIDATION_FAILED', 'Refused', { details }));
    await tryAgain();
    expect(await screen.findByText('That area is archived. Pick another one.')).toBeTruthy();
    expect(areFieldsOff()).toBe(false);
    type('Price through us', '140000');
    add();
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith('/houses/UPL-0021');
    });
    const keys = create.mock.calls.map(([, { idempotencyKey }]) => idempotencyKey);
    expect(new Set(keys.slice(0, -1)).size).toBe(1);
    expect(keys.at(-1)).not.toBe(keys[0]);
  });

  it.each(['RATE_LIMITED', 'FORBIDDEN'] as const)(
    'keeps the fields on after %s when nothing was unknown before',
    async (code) => {
      const sample = api();
      failOnce(sample, code);
      show(sample);
      await fillIn();
      add();
      expect(await screen.findByRole('alert')).toBeTruthy();
      expect(screen.queryByText(UNKNOWN)).toBeNull();
      expect(areFieldsOff()).toBe(false);
      add();
      await waitFor(() => {
        expect(push).toHaveBeenCalledWith('/houses/UPL-0021');
      });
    },
  );

  it('does not send again as another member, whose keys are their own', async () => {
    const sample = api();
    const create = loseAnswers(sample, 1);
    const session = sessionOf(memberAs('agent'));
    show(sample, 'agent', session);
    await fillIn();
    add();
    await screen.findByText(UNKNOWN);
    session.as(OTHER);
    await tryAgain();
    expect(await screen.findByText(CHECK_FIRST)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(areFieldsOff()).toBe(true);
    expect(create).toHaveBeenCalledOnce();
  });

  it('goes by who is signed in when it sends, not by who opened the page', async () => {
    const sample = api();
    const create = loseAnswers(sample, 1);
    const session = sessionOf(OTHER);
    show(sample, 'agent', session);
    await fillIn();
    add();
    await screen.findByText(UNKNOWN);
    session.as(memberAs('agent'));
    await tryAgain();
    expect(await screen.findByText(CHECK_FIRST)).toBeTruthy();
    expect(create).toHaveBeenCalledOnce();
  });

  it('sends nothing and stays editable when it cannot tell who is signed in', async () => {
    const sample = api();
    const create = vi.spyOn(sample.staff, 'createListing');
    const session = sessionOf(memberAs('agent'));
    session.getSession.mockRejectedValueOnce(new UplinkApiError('NETWORK', 'No answer'));
    show(sample, 'agent', session);
    await fillIn();
    add();
    expect(await screen.findByText('The house was not added. Please try again.')).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
    expect(areFieldsOff()).toBe(false);
  });

  it('starts over with a new key once the user saw that the house is not there', async () => {
    const sample = api();
    const create = failOnce(sample, 'NETWORK');
    const session = sessionOf(memberAs('agent'));
    show(sample, 'agent', session);
    await fillIn();
    add();
    await screen.findByText(UNKNOWN);
    expect(screen.queryByRole('button', { name: 'It is not there, add it' })).toBeNull();
    session.as(OTHER);
    await tryAgain();
    await startOver();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(areFieldsOff()).toBe(false);
    expect(create).toHaveBeenCalledOnce();
    type('Price through us', '140000');
    add();
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith('/houses/UPL-0021');
    });
    const [first, second] = create.mock.calls;
    expect(second?.[0].price.ours).toBe(14_000_000);
    expect(second?.[1].idempotencyKey).not.toBe(first?.[1].idempotencyKey);
  });

  it('offers to start over, or to try again, after the role may not add houses any more', async () => {
    const sample = api();
    const create = loseAnswers(sample, 1);
    show(sample);
    await fillIn();
    const before = await countOf(sample);
    add();
    await screen.findByText(UNKNOWN);
    create.mockRejectedValueOnce(new UplinkApiError('FORBIDDEN', 'Not allowed'));
    await tryAgain();
    expect(await screen.findByText(CHECK_FIRST)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open the Houses page' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'It is not there, add it' })).toBeTruthy();
    expect(areFieldsOff()).toBe(true);
    await tryAgain();
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith('/houses/UPL-0021');
    });
    expect(await countOf(sample)).toBe(before + 1);
  });

  it('offers to start over after three failed tries, and keeps offering it', async () => {
    const sample = api();
    const create = loseAnswers(sample, 5);
    show(sample);
    await fillIn();
    add();
    for (const calls of [1, 2, 3, 4, 5]) {
      await waitFor(() => {
        expect(create).toHaveBeenCalledTimes(calls);
      });
      expect(await screen.findByText(calls > 3 ? CHECK_FIRST : UNKNOWN)).toBeTruthy();
      await tryAgain();
    }
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith('/houses/UPL-0021');
    });
  });

  it('says on leaving that the house may already have been added, only while that is so', async () => {
    const sample = api();
    failOnce(sample, 'NETWORK');
    const session = sessionOf(memberAs('agent'));
    show(sample, 'agent', session);
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const link = document.body.appendChild(document.createElement('a'));
    link.href = '/leads';
    await fillIn();
    fireEvent.click(link);
    expect(ask).toHaveBeenLastCalledWith('Leave without saving your changes?');
    add();
    await screen.findByText(UNKNOWN);
    fireEvent.click(link);
    expect(ask).toHaveBeenLastCalledWith(
      'The house may already have been added. Leave without finding out?',
    );
    session.as(OTHER);
    await tryAgain();
    await startOver();
    fireEvent.click(link);
    expect(ask).toHaveBeenLastCalledWith('Leave without saving your changes?');
    expect(ask).toHaveBeenCalledTimes(3);
    link.remove();
    ask.mockRestore();
  });

  it('does not send again once the API may have forgotten the key', async () => {
    const sample = api();
    const create = loseAnswers(sample, 1);
    show(sample);
    await fillIn();
    add();
    await screen.findByText(UNKNOWN);
    const later = Date.now() + 23 * 60 * 60 * 1000 + 1;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    await tryAgain();
    expect(await screen.findByText(CHECK_FIRST)).toBeTruthy();
    clock.mockRestore();
    expect(create).toHaveBeenCalledOnce();
  });

  it('opens nothing when the house is added after the page was left', async () => {
    const sample = api();
    const { unmount } = show(sample);
    await fillIn();
    const answer = sample.staff.createListing.bind(sample.staff);
    // The answer comes only once the page was left, however slow the machine is.
    const left = Promise.withResolvers<undefined>();
    const create = vi
      .spyOn(sample.staff, 'createListing')
      .mockImplementation((...sent) => left.promise.then(() => answer(...sent)));
    add();
    await waitFor(() => {
      expect(create).toHaveBeenCalledOnce();
    });
    unmount();
    left.resolve(undefined);
    await create.mock.results[0]?.value;
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(push).not.toHaveBeenCalled();
  });

  it('is not offered to a role that cannot add houses', () => {
    show(api(), 'photographer');
    expect(screen.getByText('Your role cannot add houses.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add the house' })).toBeNull();
  });
});

describe('where the map opens', () => {
  it('is the area, else its city, else a city', async () => {
    const areas = await api().staff.listAreas({});
    const slemani = areas.find(({ id }) => id === sampleAreaId('slemani'));
    const sarchnar = areas.find(({ id }) => id === sampleAreaId('sarchnar'));
    if (!slemani || !sarchnar) throw new Error('The samples have no Sarchnar');
    expect(mapStart([slemani, { ...sarchnar, centroid: null }], sarchnar.id)).toEqual(
      slemani.centroid,
    );
    expect(mapStart([slemani], '')).toEqual(slemani.centroid);
    expect(mapStart([], '')).toEqual({ lat: 35.5613, lng: 45.4329 });
  });
});
