import type { UseCases } from '../../src/app.ts';
import { createSetAreaArchived } from '../../src/modules/areas/application/archive-area.ts';
import {
  createListPublicAreas,
  createListStaffAreas,
} from '../../src/modules/areas/application/list-areas.ts';
import {
  createCreateArea,
  createUpdateArea,
} from '../../src/modules/areas/application/save-area.ts';
import { createAuditTrail } from '../../src/modules/audit/application/audit-trail.ts';
import { createGetAppConfig } from '../../src/modules/settings/application/get-app-config.ts';
import {
  createGetStaffSettings,
  createUpdateSettings,
} from '../../src/modules/settings/application/staff-settings.ts';
import { city, governorate, neighbourhood, offeredCity, storedSettings } from './area-fixtures.ts';
import { InMemoryAreaRepository } from './in-memory-areas.ts';
import { InMemoryAuditLog } from './in-memory-audit-log.ts';
import { cityDirectory, InMemorySettingsRepository } from './in-memory-settings.ts';
import { inMemoryTransactions } from './in-memory-transactions.ts';
import { inMemoryMedia } from './media-use-cases.ts';

/** Every use case on in-memory adapters, holding one governorate, city and neighbourhood. */
export const inMemoryUseCases = (now = new Date('2026-12-22T10:00:00Z')) => {
  const clock = { now: () => now };
  const log = new InMemoryAuditLog();
  const audit = createAuditTrail(log, clock);
  const { transactions } = inMemoryTransactions();
  const areas = new InMemoryAreaRepository(clock.now);
  for (const area of [governorate(), city(), neighbourhood()]) areas.seed(area);
  const settings = new InMemorySettingsRepository(storedSettings());
  const cities = cityDirectory([offeredCity()]);
  const offered = {
    isOffered: (id: string) =>
      Promise.resolve(settings.stored?.values.cityIds.includes(id) ?? false),
  };
  const inUse = new Set<string>();
  const usage = { isInUse: (id: string) => Promise.resolve(inUse.has(id)) };
  const writes = { areas, offeredCities: offered, usage, audit, transactions };
  const media = inMemoryMedia();
  const useCases: UseCases = {
    areas: {
      listStaffAreas: createListStaffAreas(areas),
      listPublicAreas: createListPublicAreas(areas, offered),
      createArea: createCreateArea(writes),
      updateArea: createUpdateArea(writes),
      setAreaArchived: createSetAreaArchived({ ...writes, clock }),
    },
    settings: {
      getStaffSettings: createGetStaffSettings(settings),
      updateSettings: createUpdateSettings({ settings, cities, audit, transactions, clock }),
      getAppConfig: createGetAppConfig(settings, cities),
    },
    media: media.useCases,
  };
  return { useCases, areas, settings, log, inUse, media };
};
