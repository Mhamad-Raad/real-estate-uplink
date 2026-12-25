import type { Overview } from '@uplink/contracts';

export type DayCount = Overview['leadsPerDay'][number];

/** The four numbers at the top of the Overview. */
export const counters = (overview: Overview) => ({
  newLeads: overview.leads.new,
  newSubmissions: overview.submissions.new,
  publishedHouses: overview.listings.published,
  views: overview.viewsPerDay.reduce((sum, { count }) => sum + count, 0),
});

const STEPS = [1, 2, 2.5, 3, 4, 5] as const;

/**
 * A clean top for the value axis and its ticks: 0, half and the top, on 1, 2, 2.5, 3, 4 or 5 times a power
 * of ten, so the gridlines fall on round numbers (dataviz: clean ticks).
 */
export const valueScale = (largest: number): { readonly top: number; readonly ticks: number[] } => {
  if (largest <= 0) return { top: 1, ticks: [0, 1] };
  const half = largest / 2;
  const power = 10 ** Math.floor(Math.log10(half));
  // Counts are whole, so a step such as 2.5 is used only where it stays whole (25, 250, …).
  const steps = STEPS.map((candidate) => candidate * power).filter(Number.isInteger);
  const rounded = Math.max(1, steps.find((step) => step >= half) ?? 10 * power);
  return { top: rounded * 2, ticks: [0, rounded, rounded * 2] };
};

/** A calendar day in Iraq as a moment inside it (noon there), for the date formatter. */
export const dayToDate = (day: string) => new Date(`${day}T12:00:00+03:00`);

export const isAllZero = (days: readonly DayCount[]) => days.every(({ count }) => count === 0);
