import type { ReferenceCitation } from '@iyulab/chat-components';
import type { ReportSource } from '../document.js';
import { headingOf } from '../document.js';
import { findFences, linesOf } from '../fences.js';

/** Code, an escaped bracket, or `[n]` that is neither a link nor the name of one. */
const MARK = /(?<!`)(`+)(?!`)[^]*?(?<!`)\1(?!`)|\\\[|\[(\d{1,3})\](?!\(|:|\[(?!\d{1,3}\]))/g;
/** The viewer drops these too, and places are counted without them. */
const NO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g;

/**
 * The body as the viewer draws it: without a first heading that only repeats the title above it, and with every `[n]` that names a
 * source taken out of the text and given as a citation in its place.
 */
export function bodyFor(body: string, title: string, sources: readonly ReportSource[]): { value: string; refs: ReferenceCitation[] } {
  const lines = linesOf(body.replace(NO_WIDTH, ''));
  const first = lines.findIndex((line) => line.trim() !== '');
  if (first >= 0 && headingOf(lines[first]) === title) lines.splice(0, first + 1);

  const text = lines.join('\n');
  const inFence = new Set(findFences(text).flatMap(({ from, to }) => Array.from({ length: to - from + 1 }, (_, i) => from + i)));
  const refs: ReferenceCitation[] = [];
  let value = '';
  lines.forEach((line, at) => {
    if (at > 0) value += '\n';
    if (inFence.has(at)) { value += line; return; }
    let done = 0;
    for (const mark of line.matchAll(MARK)) {
      const source = mark[2] === undefined ? undefined : sources[Number(mark[2]) - 1];
      if (!source) continue;
      value += line.slice(done, mark.index);
      done = mark.index + mark[0].length;
      const { title: name, url, note } = source;
      refs.push({ startIndex: value.length, endIndex: value.length, label: mark[2], sources: [{ type: url ? 'web' : 'document', title: name, url, snippet: note }] });
    }
    value += line.slice(done);
  });
  return { value, refs };
}
