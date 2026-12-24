import type { ReportProblem } from './document.js';
import { findFences, linesOf } from './fences.js';

/** Says why the text of a fence cannot be drawn, or nothing when it can. */
export type FenceCheck = (body: string) => string | undefined;

export interface CheckOptions {
  /** Fences that are drawn, by language. Others are code and are not looked into. */
  fences?: Readonly<Record<string, FenceCheck>>;
  /** Shorter bodies are `empty`. Default 50 characters. */
  minLength?: number;
}

/** A problem found in a body. `remake`: the text is not a whole report — only making it again helps. */
export interface FoundProblem extends ReportProblem {
  remake: boolean;
}

const THINK = /<(\/?)think>/gi;

/** A check for a fence whose text is JSON: it must parse, and then pass `check`. */
export function jsonFence(check?: (value: unknown) => string | undefined): FenceCheck {
  return (body) => {
    let value: unknown;
    try {
      value = JSON.parse(body);
    } catch {
      return 'not JSON';
    }
    return check?.(value);
  };
}

/**
 * Takes the reasoning of a model off the text: `<think>…</think>`, and everything before a `</think>` whose beginning was cut away.
 * Tags shown in code stay. A `<think>` that never ends is left for `checkReport` to find.
 */
export function cleanBody(text: string): string {
  let rest = text.trim();
  // At the very start the tag is reasoning whatever is inside it, even half a fence.
  for (let end; /^<think>/i.test(rest) && (end = rest.search(/<\/think>/i)) >= 0; ) rest = rest.slice(end + '</think>'.length).trim();
  let cleaned = '';
  let from = 0;
  let openAt = -1;
  for (const { close, at, end } of thinkTags(rest)) {
    if (!close) {
      if (openAt < 0) openAt = at;
    } else {
      cleaned = openAt < 0 ? '' : cleaned + rest.slice(from, openAt);
      from = end;
      openAt = -1;
    }
  }
  return (cleaned + rest.slice(from)).trim();
}

/** Looks for what makes a body unfit to be kept as it is. Clean it first. */
export function checkReport(body: string, { fences = {}, minLength = 50 }: CheckOptions = {}): FoundProblem[] {
  const problems: FoundProblem[] = [];
  const length = body.trim().length;
  if (length < minLength) problems.push({ code: 'empty', text: `The body has ${length} characters, fewer than ${minLength}`, remake: true });
  const found = findFences(body);
  if (found.some((f) => f.open)) problems.push({ code: 'open-fence', text: 'The text stops inside a code fence', remake: true });
  if (thinkTags(body).at(-1)?.close === false) problems.push({ code: 'open-reasoning', text: 'The text stops inside its reasoning', remake: true });
  for (const { lang, body: inside, open } of found) {
    const reason = open ? undefined : reasonOf(fences, lang, inside);
    if (reason) problems.push({ code: 'bad-block', text: `${lang}: ${reason}`, remake: false });
  }
  return problems;
}

/** Turns the fences that cannot be drawn into `json` code. The data stays readable; only the drawing is missing. */
export function demoteBlocks(body: string, fences: Readonly<Record<string, FenceCheck>>): string {
  const lines = linesOf(body);
  for (const { lang, body: inside, from, infoAt } of findFences(body)) {
    if (reasonOf(fences, lang, inside)) lines[from] = `${lines[from].slice(0, infoAt)}json`;
  }
  return lines.join('\n');
}

const reasonOf = (fences: Readonly<Record<string, FenceCheck>>, lang: string, body: string): string | undefined =>
  Object.hasOwn(fences, lang) ? fences[lang](body) : undefined;

/** The `think` tags that are not shown in code. A fence that never ends hides nothing — the text was cut there. */
function thinkTags(text: string): { close: boolean; at: number; end: number }[] {
  const shown = new Set<number>();
  for (const { from, to, open } of findFences(text)) if (!open) for (let at = from; at <= to; at++) shown.add(at);
  const tags = [];
  let start = 0;
  let index = 0;
  for (const [line, ending = ''] of [...text.matchAll(/([^\r\n]*)(\r\n|\n|\r|$)/g)].map((m) => [m[1], m[2]])) {
    // Inline code is blanked, not cut out, so that places keep their number.
    const plain = shown.has(index++) ? '' : line.replace(/(`+)(?!`).*?(?<!`)\1(?!`)/g, (code) => ' '.repeat(code.length));
    for (const tag of plain.matchAll(THINK)) tags.push({ close: tag[1] === '/', at: start + tag.index, end: start + tag.index + tag[0].length });
    start += line.length + ending.length;
  }
  return tags;
}
