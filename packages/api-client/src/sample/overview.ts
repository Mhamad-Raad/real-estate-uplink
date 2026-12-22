import {
  type Overview,
  leadStatusSchema,
  listingStatusSchema,
  overviewSchema,
  submissionStatusSchema,
} from '@uplink/contracts';
import type { SampleStore } from './store.ts';

const DAY_MS = 86_400_000;
/** Iraq is UTC+3 all year, so a day there starts at 21:00 UTC the evening before. */
const BAGHDAD_OFFSET_MS = 3 * 3_600_000;
const DAYS = 14;

const countBy = <Key extends string>(keys: readonly Key[], values: readonly Key[]) =>
  Object.fromEntries(keys.map((key) => [key, values.filter((value) => value === key).length]));

const baghdadDay = (instant: number) =>
  new Date(instant + BAGHDAD_OFFSET_MS).toISOString().slice(0, 10);

export const overview = ({ state, now }: SampleStore): Overview => {
  const today = now().getTime();
  const leadDays = state.leads.map(({ createdAt }) => baghdadDay(Date.parse(createdAt)));
  return overviewSchema.parse({
    listings: countBy(
      listingStatusSchema.options,
      state.listings.map(({ status }) => status),
    ),
    leads: countBy(
      leadStatusSchema.options,
      state.leads.map(({ status }) => status),
    ),
    submissions: countBy(
      submissionStatusSchema.options,
      state.submissions.map(({ status }) => status),
    ),
    leadsPerDay: Array.from({ length: DAYS }, (_, index) => {
      const day = baghdadDay(today - (DAYS - 1 - index) * DAY_MS);
      return { day, count: leadDays.filter((leadDay) => leadDay === day).length };
    }),
  });
};
