import type * as Widgets from '@iyulab/u-widgets';
import type { Drawing } from '../static.js';

type Json = Record<string, unknown>;
type Spec = Json & { widget: string };
type Row = string[];

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value));

const STEPS: Record<string, Record<string, string>> = {
  en: { done: 'Done', active: 'In progress', pending: 'To do', error: 'Failed' },
  ko: { done: '마침', active: '하는 중', pending: '할 일', error: '실패' },
};

/** Widgets whose rows read «name · value»: side by side in a group, they are rows of one table. */
const FIGURES = new Set(['metric', 'stat-group', 'gauge', 'progress', 'status']);

/**
 * A widget as it stands in a file. A chart is drawn by its engine. The others are made of elements that need a browser, so the file holds
 * what they say — their values, as a table.
 */
export function valuesOf(source: Spec, core: typeof Widgets, locale: string, chart: (spec: Spec) => string): Drawing {
  const caption = typeof source.title === 'string' && source.title ? source.title : undefined;
  const spec = core.normalize(source as unknown as Parameters<typeof core.normalize>[0]) as unknown as Spec;
  if (spec.widget.startsWith('chart.')) return { svg: chart(source), caption };
  if (spec.widget !== 'compose') {
    const table = tableOf(spec, core, locale);
    if (!table.rows.length) throw new Error(`the ${spec.widget} has no data`);
    return { table, caption };
  }
  const parts: Drawing[] = [];
  let joined: Row[] | undefined;
  for (const child of (spec.children ?? []) as Spec[]) {
    if (child.widget === 'divider') continue;
    const part = valuesOf(child, core, locale, chart);
    const rows = FIGURES.has(child.widget) && !child.title && typeof part === 'object' && 'table' in part ? part.table.rows.map((row) => [...row]) : undefined;
    if (rows && joined) joined.push(...rows);
    else {
      parts.push(rows ? { table: { rows } } : part);
      joined = rows;
    }
  }
  if (!parts.length) throw new Error('the compose has no children');
  // Joined rows may differ in length: a metric with a change next to one without.
  for (const part of parts) {
    if (typeof part !== 'object' || !('table' in part) || part.table.head) continue;
    const width = Math.max(...part.table.rows.map((row) => row.length));
    part.table = { rows: part.table.rows.map((row) => [...row, ...Array<string>(width - row.length).fill('')]) };
  }
  return { parts, caption };
}

function tableOf(spec: Spec, core: typeof Widgets, locale: string): { head?: Row; rows: Row[] } {
  const { widget } = spec;
  const options = isObject(spec.options) ? spec.options : {};
  const tag = typeof options.locale === 'string' ? options.locale : locale;
  const items = [spec.data ?? []].flat().filter((item): item is Json => isObject(item));
  const write = (value: unknown, format: unknown = options.format) =>
    (typeof value === 'number' || typeof format === 'string' ? core.formatValue(value, typeof format === 'string' ? format : 'number', tag) : text(value));
  const unitOf = (value: string, unit: unknown) => (unit == null || unit === '' || (unit === '%' && value.endsWith('%')) ? value : `${value}${/^[%\p{Script=Hangul}]/u.test(text(unit)) ? '' : '\u00a0'}${text(unit)}`);
  const tone = (item: Json) => (core.isTone(item.tone) ? { mark: core.toneMark(item.tone), word: core.toneLabel(item.tone, core.getLocaleStrings(tag)) } : undefined);
  const named = (row: (item: Json) => Row) => ({ rows: items.map(row) });

  switch (widget) {
    case 'metric':
    case 'stat-group':
      return even(named((item) => {
        const change = typeof item.change === 'number' ? `${item.change > 0 ? '+' : ''}${item.change}${text(item.changeUnit ?? '%')}` : '';
        const arrow = { up: '▲ ', down: '▼ ' }[text(item.trend)] ?? '';
        return [text(item.label ?? (items.length === 1 ? spec.title : '')), `${text(item.prefix)}${unitOf(write(item.value, item.format ?? options.format), item.unit)}${text(item.suffix)}`, change && arrow + change];
      }));
    case 'gauge':
    case 'progress':
      return named((item) => {
        const unit = options.unit ?? item.unit ?? '';
        const range = `${write(item.min ?? options.min ?? 0)}–${unitOf(write(item.max ?? options.max ?? 100), unit)}`;
        return [text(item.label ?? options.label ?? spec.title), `${unitOf(write(item.value), unit)} (${range})`];
      });
    case 'bar-list':
      return even(named((item) => [text(item.label), unitOf(write(item.value, item.format ?? options.format), item.unit), text(item.note)]));
    case 'status':
    case 'status-card':
    case 'status-grid':
      return even(named((item) => {
        const state = tone(item);
        const value = text(item.status) || (item.value == null ? state?.word ?? '' : unitOf(write(item.value, item.format), item.unit));
        return [text(item.label ?? item.title), `${state ? `${state.mark} ` : ''}${value}`, text(item.subtitle ?? item.description)];
      }));
    case 'steps':
      return even(named((item) => [text(item.label), (STEPS[new Intl.Locale(tag).language] ?? STEPS.en)[text(item.status)] ?? (STEPS[new Intl.Locale(tag).language] ?? STEPS.en).pending, text(item.description)]));
    case 'kv':
      if (isObject(spec.data)) return { rows: Object.entries(spec.data).map(([key, value]) => [key, write(value)]) };
      break;
    case 'callout':
    case 'header':
      return even(named((item) => [text(item.title ?? item.text), text(item.message ?? item.subtitle)]));
  }
  // Rows of anything else: the columns it names, or the fields it has.
  const own = Array.isArray(spec.columns) ? spec.columns.filter((c): c is Json => isObject(c) && typeof c.field === 'string') : [];
  const fields = own.length ? own : [...new Set(items.flatMap((item) => Object.keys(item)))].map((field): Json => ({ field }));
  return { head: fields.map((c) => text(c.label ?? c.field)), rows: items.map((item) => fields.map((c) => unitOf(write(item[text(c.field)], c.format), c.unit))) };
}

/** Without the columns nobody filled. */
function even({ rows }: { rows: Row[] }): { rows: Row[] } {
  const filled = rows[0]?.map((_cell, at) => at < 2 || rows.some((row) => row[at])) ?? [];
  return { rows: rows.map((row) => row.filter((_cell, at) => filled[at])) };
}
