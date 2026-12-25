import { NotFoundError } from '../../../shared/kernel/errors.ts';
import { ensureCan } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Area } from '../domain/area.ts';
import type { AreaRepository, OfferedCities } from './ports.ts';

const forCity = async (areas: AreaRepository, cityId: string, activeOnly: boolean) => {
  const found = await areas.list({ cityId, activeOnly });
  if (!found.some(({ id, kind }) => id === cityId && kind === 'city')) {
    throw new NotFoundError('city');
  }
  return found;
};

/** The Areas screen: every area, or one city and its neighbourhoods; archived ones included. */
export const createListStaffAreas =
  (areas: AreaRepository) =>
  async (context: StaffContext, query: { readonly cityId?: string | undefined }) => {
    ensureCan(context.actor, 'referenceData.view');
    return query.cityId === undefined
      ? areas.list({ activeOnly: false })
      : forCity(areas, query.cityId, false);
  };

/** The area picker in the app: a city on offer and its active neighbourhoods. */
export const createListPublicAreas =
  (areas: AreaRepository, offeredCities: OfferedCities) =>
  async (cityId: string): Promise<Area[]> => {
    if (!(await offeredCities.isOffered(cityId, { lock: false }))) {
      throw new NotFoundError('city');
    }
    return forCity(areas, cityId, true);
  };
