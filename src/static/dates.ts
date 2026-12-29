import type { Report } from '../document.js';

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const OFFSET = /(Z|[+-]\d{2}:\d{2})$/;

/**
 * A file is read anywhere and at any time after, so a date in it always names its year, and a time stands as its writer's clock said it,
 * with the offset beside it. The zone of the server that makes the file does not show.
 */
function format(text: string, locale: string): { at: Date; as: Intl.DateTimeFormat } {
  const day = { year: 'numeric', month: 'long', day: 'numeric' } as const;
  if (DAY_ONLY.test(text)) return { at: new Date(text), as: new Intl.DateTimeFormat(locale, { ...day, timeZone: 'UTC' }) };
  const offset = OFFSET.exec(text)?.[1];
  const zone = !offset || offset === 'Z' ? 'UTC' : offset;
  return {
    at: new Date(offset ? text : `${text}Z`),
    as: new Intl.DateTimeFormat(locale, { ...day, hour: 'numeric', minute: '2-digit', timeZone: zone, ...(offset && { timeZoneName: zone === 'UTC' ? 'short' : 'shortOffset' }) }),
  };
}

export function momentText(text: string, locale: string): string {
  const { at, as } = format(text, locale);
  return as.format(at);
}

export function periodText({ from, to }: NonNullable<Report['period']>, locale: string): string {
  if (from === to) return momentText(from, locale);
  const [a, b] = [format(from, locale), format(to, locale)];
  const alike = DAY_ONLY.test(from) === DAY_ONLY.test(to) && a.as.resolvedOptions().timeZone === b.as.resolvedOptions().timeZone;
  return alike && a.at <= b.at ? a.as.formatRange(a.at, b.at) : `${a.as.format(a.at)} – ${b.as.format(b.at)}`;
}
