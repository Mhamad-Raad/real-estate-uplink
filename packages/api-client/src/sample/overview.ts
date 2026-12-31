import {
  OVERVIEW_DAYS,
  type Overview,
  leadStatusSchema,
  listingStatusSchema,
  overviewSchema,
  submissionStatusSchema,
} from '@uplink/contracts';
import { intBetween, seededRandom, seedFrom } from '@uplink/contracts/samples';
import { listingsInReach } from './staff-listing-view.ts';
import type { SampleStore } from './store.ts';

const DAY_MS = 86_400_000;
/** Iraq is UTC+3 all year, so a day there starts at 21:00 UTC the evening before. */
const BAGHDAD_OFFSET_MS = 3 * 3_600_000;

const countBy = <Key extends string>(keys: readonly Key[], values: readonly Key[]) =>
  Object.fromEntries(keys.map((key) => [key, values.filter((value) => value === key).length]));

const baghdadDay = (instant: number) =>
  new Date(instant + BAGHDAD_OFFSET_MS).toISOString().slice(0, 10);

/**
 * The samples have no view events, so each day gets a fixed made-up number: about 25 views per
 * published house, the same for the same day and the same number of houses.
 */
const sampleViews = (day: string, published: number) =>
  published * intBetween(seededRandom(seedFrom(`views:${day}`)), 15, 35);

/** Photographers get the numbers of their own houses; the inbox numbers are the whole team's. */
export const overview = (store: SampleStore): Overview => {
  const { state, now } = store;
  const houses = listingsInReach(store);
  const today = now().getTime();
  const days = Array.from({ length: OVERVIEW_DAYS }, (_, index) =>
    baghdadDay(today - (OVERVIEW_DAYS - 1 - index) * DAY_MS),
  );
  const published = houses.filter(({ status }) => status === 'published').length;
  const leadDays = state.leads.map(({ createdAt }) => baghdadDay(Date.parse(createdAt)));
  return overviewSchema.parse({
    listings: countBy(
      listingStatusSchema.options,
      houses.map(({ status }) => status),
    ),
    leads: countBy(
      leadStatusSchema.options,
      state.leads.map(({ status }) => status),
    ),
    submissions: countBy(
      submissionStatusSchema.options,
      state.submissions.map(({ status }) => status),
    ),
    leadsPerDay: days.map((day) => ({
      day,
      count: leadDays.filter((leadDay) => leadDay === day).length,
    })),
    viewsPerDay: days.map((day) => ({ day, count: sampleViews(day, published) })),
  });
};
