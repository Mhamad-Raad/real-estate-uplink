import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createQueryClient, UplinkApiError, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import type { StaffRole } from '@uplink/contracts';
import { sampleAreaId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

const show = (api: SampleApi, role: StaffRole = 'agent') =>
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <StaffRoleProvider staff={memberAs(role)}>
        <UplinkApiProvider api={api} queryClient={createQueryClient()}>
          <NewHouseForm />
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
const api = () => createSampleApi({ now: () => SAMPLE_EPOCH });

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

  it('never adds the house twice when the answer was lost and it was edited since', async () => {
    const sample = api();
    const real = sample.staff.createListing.bind(sample.staff);
    vi.spyOn(sample.staff, 'createListing').mockImplementationOnce(async (...sent) => {
      await real(...sent);
      throw new UplinkApiError('NETWORK', 'No answer');
    });
    show(sample);
    await fillIn();
    add();
    expect(await screen.findByText(/We cannot tell if the house was added/)).toBeTruthy();
    type('Price through us', '140000');
    add();
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith('/houses/UPL-0021');
    });
    const [newest, next] = (
      await sample.staff.listListings({ sort: { by: 'code', order: 'desc' } }, {})
    ).items;
    expect(newest?.price.ours).toBe(14_000_000);
    expect(next?.code).toBe('UPL-0020');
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
