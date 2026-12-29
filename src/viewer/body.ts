import type { ReferenceCitation } from '@iyulab/chat-components';
import { readBody } from '../body.js';
import type { ReportSource } from '../document.js';

/** The body with its citations as the markdown block takes them. */
export function bodyFor(body: string, title: string, sources: readonly ReportSource[]): { value: string; refs: ReferenceCitation[] } {
  const { value, citations } = readBody(body, title, sources);
  const refs = citations.map(({ at, source }): ReferenceCitation => {
    const { title: name, url, note } = sources[source];
    return { startIndex: at, endIndex: at, label: String(source + 1), sources: [{ type: url ? 'web' : 'document', title: name, url, snippet: note }] };
  });
  return { value, refs };
}
