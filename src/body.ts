import type { ReportSource } from './document.js';
import { headingOf } from './document.js';
import { findFences, linesOf } from './fences.js';

/** Code, an escaped bracket, or `[n]` that is neither a link nor the name of one. */
const MARK = /(?<!`)(`+)(?!`)[^]*?(?<!`)\1(?!`)|\\\[|\[(\d{1,3})\](?!\(|:|\[(?!\d{1,3}\]))/g;
/** The markdown block drops these too, and places are counted without them. A joiner (U+200D) stays: it holds an emoji together. */
const NO_WIDTH = /[\u200B\u200C\u200E\u200F\uFEFF]/g;

/** The place of a citation in the text, and the index of the source it names. */
export interface Citation {
  at: number;
  source: number;
}

/**
 * The body as it is drawn under its title: without a first heading that only repeats that title, and with every `[n]` that names a
 * source taken out of the text and given as a citation in its place.
 */
export function readBody(body: string, title: string, sources: readonly ReportSource[]): { value: string; citations: Citation[] } {
  const lines = linesOf(body.replace(NO_WIDTH, ''));
  const first = lines.findIndex((line) => line.trim() !== '');
  if (first >= 0 && headingOf(lines[first]) === title) lines.splice(0, first + 1);

  const text = lines.join('\n');
  const inFence = new Set(findFences(text).flatMap(({ from, to }) => Array.from({ length: to - from + 1 }, (_, i) => from + i)));
  const citations: Citation[] = [];
  let value = '';
  lines.forEach((line, at) => {
    if (at > 0) value += '\n';
    if (inFence.has(at)) { value += line; return; }
    let done = 0;
    for (const mark of line.matchAll(MARK)) {
      const source = mark[2] === undefined ? -1 : Number(mark[2]) - 1;
      if (!sources[source]) continue;
      value += line.slice(done, mark.index);
      done = mark.index + mark[0].length;
      citations.push({ at: value.length, source });
    }
    value += line.slice(done);
  });
  return { value, citations };
}

/** Fewer sections than this need no table of contents. */
const FEWEST_CONTENTS = 3;

/** What a table of contents lists: the two highest levels the text uses. */
export function contentsOf<T extends { level: number; text: string }>(headings: readonly T[]): T[] {
  const top = Math.min(...headings.map(({ level }) => level));
  const entries = headings.filter(({ level, text }) => level <= top + 1 && text !== '');
  return entries.length < FEWEST_CONTENTS ? [] : entries;
}

/** Sources can come from outside: only addresses that open a page are links. */
export function safeUrl(url: string | undefined): string | undefined {
  return url !== undefined && /^https?:\/\//i.test(url) ? url : undefined;
}
