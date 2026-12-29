import { formatDate, formatDateRange } from '@iyulab/components/utilities/format';
import type { Report } from '../document.js';

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const yearOf = (text: string) => (DAY_ONLY.test(text) ? Number(text.slice(0, 4)) : new Date(text).getFullYear());

function partsFor(years: number[], withYear: boolean, withTime: boolean): Intl.DateTimeFormatOptions {
  const elsewhere = years.some((year) => year !== new Date().getFullYear());
  return {
    ...(withYear && elsewhere && { year: 'numeric' }), month: 'long', day: 'numeric',
    ...(withTime && { hour: 'numeric', minute: '2-digit' }),
  };
}

/** The period as a reader says it. The year is there only when it is not this one. */
export function periodText({ from, to }: NonNullable<Report['period']>, withYear = true): string {
  const parts = partsFor([yearOf(from), yearOf(to)], withYear, !DAY_ONLY.test(from) || !DAY_ONLY.test(to));
  return from === to ? formatDate(from, parts) : formatDateRange(from, to, parts);
}

export function momentText(made: string, withYear = true): string {
  return formatDate(made, partsFor([yearOf(made)], withYear, !DAY_ONLY.test(made)));
}

/** The year an issue belongs to, or `undefined` when nothing says so. */
export function issueYear({ period, made }: Pick<Partial<Report>, 'period' | 'made'>): number | undefined {
  const at = period?.to ?? made;
  const year = at === undefined ? NaN : yearOf(at);
  return Number.isNaN(year) ? undefined : year;
}
