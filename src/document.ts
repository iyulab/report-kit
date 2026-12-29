import { findFences, linesOf } from './fences.js';

/** `ready`; `flawed`: can be read, but something in it could not be drawn; `failed`: could not be made. */
export type ReportState = 'ready' | 'flawed' | 'failed';

/** Something wrong with a report. `code` is for programs, `text` for people. */
export interface ReportProblem {
  code: string;
  text: string;
}

export interface ReportSource {
  title: string;
  /** Untrusted: check the scheme before making it a link. */
  url?: string;
  note?: string;
}

/** What an app may keep in a field of its own. A number comes back as text, so write it as text. */
export type HeaderValue = string | readonly unknown[] | { readonly [key: string]: unknown };

export interface Report {
  title: string;
  /** Key of the issue. Unique within one report, and in text order it is in time order. */
  issue?: string;
  /** The period covered — dates (both ends included) or times, ISO 8601. */
  period?: { from: string; to: string };
  /** When it was made — ISO 8601 with an offset. */
  made?: string;
  state: ReportState;
  /** Why the state is `flawed` or `failed`. */
  problems: ReportProblem[];
  sources: ReportSource[];
  /** Fields this contract does not name. They are kept when the report is written again. */
  extra: Record<string, HeaderValue>;
  /** Markdown after the header. */
  body: string;
}

const RULE = '---';
const FIELD = /^([A-Za-z_][\w-]*):(?:[ \t]+(.*))?$/s;
const STATES: readonly unknown[] = ['ready', 'flawed', 'failed'];
const KNOWN = ['title', 'issue', 'period', 'made', 'state', 'problems', 'sources'];

const isText = (v: unknown): v is string => typeof v === 'string';
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const TIME = /^(?!0000)(\d{4})-(\d\d)-(\d\d)(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/;
/** A day of the calendar, and a time of day when there is one. `Date.parse` takes nearly anything that has a number in it. */
const isTime = (text: string): boolean => {
  const [, year, month, day] = (TIME.exec(text) ?? []).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const isTextOrNone = (v: unknown) => v === undefined || isText(v);

/** Whether a known field has the shape the contract gives it. */
const SHAPES: Record<string, (value: unknown) => boolean> = {
  title: isText,
  issue: isText,
  made: (v) => isText(v) && isTime(v),
  state: (v) => STATES.includes(v),
  period: (v) => isObject(v) && isText(v.from) && isText(v.to),
  problems: (v) => Array.isArray(v) && v.every((p) => isObject(p) && isText(p.code) && isText(p.text)),
  sources: (v) => Array.isArray(v) && v.every((s) => isObject(s) && isText(s.title) && isTextOrNone(s.url) && isTextOrNone(s.note)),
};

/**
 * Reads a report. Any markdown is one: without a header the title is its first heading and the state is `ready`.
 *
 * `unread` lists header lines that could not be understood — nothing is dropped in silence. A `state` that is not understood reads as
 * `flawed`, never as `ready`.
 */
export function readReport(text: string): Report & { unread: string[] } {
  const { header, body } = split(text.replace(/^\uFEFF/, ''));
  const fields = new Map<string, unknown>();
  const unread: string[] = [];
  let unknownState = false;
  for (const line of header) {
    if (line.trim() === '' || line.startsWith('#')) continue;
    const [, name, raw = ''] = FIELD.exec(line) ?? [];
    const value = name === undefined || fields.has(name) ? undefined : valueOf(raw.trim());
    if (value === undefined || (Object.hasOwn(SHAPES, name) && !SHAPES[name](value))) {
      unread.push(line);
      if (name === 'state') unknownState = true;
    } else fields.set(name, value);
  }
  const issue = fields.get('issue') as string | undefined;
  return {
    title: (fields.get('title') as string | undefined) || firstHeading(body) || issue || '',
    issue,
    period: fields.get('period') as Report['period'],
    made: fields.get('made') as string | undefined,
    state: (fields.get('state') as ReportState | undefined) ?? (unknownState ? 'flawed' : 'ready'),
    problems: (fields.get('problems') as ReportProblem[] | undefined) ?? [],
    sources: (fields.get('sources') as ReportSource[] | undefined) ?? [],
    extra: Object.fromEntries([...fields].filter(([name]) => !KNOWN.includes(name))) as Report['extra'],
    body,
    unread,
  };
}

/**
 * Writes a report. The header always comes first and is written here, so a body — often the text of a model — that begins with a
 * header of its own stays body and cannot set the state or the sources.
 */
export function writeReport(report: Partial<Report> & Pick<Report, 'body'>): string {
  const { title, issue, period, made, state = 'ready', problems, sources, extra = {}, body } = report;
  const known: Record<string, unknown> = {
    title: title || undefined, issue, period, made, state,
    problems: problems?.length ? problems.map(({ code, text }) => ({ code, text })) : undefined, sources: sources?.length ? sources : undefined,
  };
  const lines = Object.entries(known).filter(([, value]) => value !== undefined).map(([name, value]) => {
    if (!SHAPES[name](value)) throw new TypeError(`writeReport: "${name}" does not have the shape of the contract`);
    return `${name}: ${textOf(value)}`;
  });
  for (const [name, value] of Object.entries(extra)) {
    if (value === undefined || value === null || KNOWN.includes(name)) continue;
    if (!FIELD.test(`${name}:`)) throw new TypeError(`writeReport: "${name}" cannot be the name of a field`);
    lines.push(`${name}: ${textOf(value)}`);
  }
  return [RULE, ...lines, RULE, body].join('\n');
}

/** A header is there when the text begins with a rule, a field right after it, and another rule later. Otherwise it is all body. */
function split(text: string): { header: string[]; body: string } {
  const lines = linesOf(text);
  const end = lines.indexOf(RULE, 1);
  if (lines[0] !== RULE || end < 0 || !FIELD.test(lines[1])) return { header: [], body: text };
  return { header: lines.slice(1, end), body: lines.slice(end + 1).join('\n') };
}

/** `undefined` when it is not a value of the contract. */
function valueOf(raw: string): HeaderValue | undefined {
  if (!/^["[{]/.test(raw)) return raw;
  try {
    return JSON.parse(raw) as HeaderValue;
  } catch {
    return undefined;
  }
}

/** Text as it is when any YAML reader would read the same text back, otherwise JSON on one line — which is YAML too. */
function textOf(value: unknown): string {
  const plain = String(value);
  if (typeof value !== 'object' && /^[\p{L}\p{N}]/u.test(plain) && !/[\p{Cc}\u2028\u2029]|: | #|:$|\s$/u.test(plain)
    && !/^(?:true|false|null|yes|no|on|off|y|n|0[xob][\da-f]+|[\d.,_:+\-e]*)$/i.test(plain)) return plain;
  // One space after `:` and `,`: older YAML readers need it.
  return JSON.stringify(typeof value === 'object' ? value : plain, null, 1).replace(/\n */g, ' ')
    // Line ends to some YAML readers.
    .replace(/[\u0085\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function firstHeading(body: string): string | undefined {
  const lines = linesOf(body);
  for (const { from, to } of findFences(body)) lines.fill('', from, to + 1);
  for (const line of lines) {
    const heading = headingOf(line);
    if (heading) return heading;
  }
  return undefined;
}

/** The words of a heading line, without the marks around them. */
export function headingOf(line: string): string | undefined {
  return /^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(line)?.[1].replace(/\*|`|__/g, '').trim();
}
