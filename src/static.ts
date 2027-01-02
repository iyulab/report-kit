import { escapeHtmlText as escape } from '@iyulab/chat-components/utilities/sanitizers';
import { contentsOf, readBody, safeUrl } from './body.js';
import { readReport, type Report } from './document.js';
import { momentText, periodText } from './static/dates.js';
import { codeBlock, toHtml } from './static/markdown.js';
import { STYLE } from './static/style.js';
import { inlineSvg } from './static/svg.js';
import { WORDS, type ReportMessageKey } from './words.js';

export type { Report, ReportMessageKey };

/** What a figure is made of when it is not a picture: its values, as text. The first cell of a row names it. */
export interface FigureTable {
  head?: readonly string[];
  rows: readonly (readonly string[])[];
}

/** A drawing: the SVG — or its values, or several drawings that belong together — and words to stand over it when it does not say its own title. */
export type Drawing = string | ({ caption?: string } & ({ svg: string } | { table: FigureTable } | { parts: readonly Drawing[] }));

/** Draws the text inside a fence. Throw, or return `undefined`, when it cannot be drawn: the reader gets the text as code. */
export type DrawFence = (body: string) => Drawing | undefined | Promise<Drawing | undefined>;

export interface StaticOptions {
  /**
   * What draws a fence, by its name. The SVG goes into the page as it is, so give it an engine that escapes what it draws, not the text of
   * the report. A fence with no entry is shown as code.
   */
  draw?: Readonly<Record<string, DrawFence>>;
  /** Told about every drawing that did not come to be. */
  onUndrawn?: (lang: string, reason: unknown) => void;
  /** Language of the words around the text and of the dates. Default `en`. */
  locale?: string;
  /** Words for a language report-kit has none for, or instead of its own. `en` and `ko` are there. */
  words?: Partial<Record<ReportMessageKey, string>>;
  /**
   * The address an image is shown from, usually a `data:` one so that the file stays whole. Without it, or when it returns `undefined`,
   * an image that is not in the text itself becomes a link: opening the file then asks nobody for anything.
   */
  image?: (src: string) => string | undefined;
}

/** Where the entries of the source list are. No heading gets such an id: a dot is not kept in one. */
const sourceId = (index: number) => `source.${index + 1}`;
const DATA_IMAGE = /^data:image\/[a-z0-9.+-]+[;,]/i;

function figure(drawing: Drawing, prefix: () => string): string {
  const given = typeof drawing === 'string' ? { svg: drawing } : drawing;
  const caption = given.caption ? `<figcaption>${escape(given.caption)}</figcaption>` : '';
  if ('parts' in given) return `<figure>${caption}${given.parts.map((part) => figure(part, prefix)).join('')}</figure>`;
  if ('table' in given) {
    const { head, rows } = given.table;
    const cells = (row: readonly string[]) => row.map((cell, i) => (i === 0 ? `<th scope="row">${escape(cell)}</th>` : `<td>${escape(cell)}</td>`)).join('');
    return `<figure>${caption}<table>${head ? `<thead><tr>${head.map((cell) => `<th scope="col">${escape(cell)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map((row) => `<tr>${cells(row)}</tr>`).join('')}</tbody></table></figure>`;
  }
  const inline = inlineSvg(given.svg, prefix());
  if (inline === undefined) throw new Error(given.svg ? 'What it was drawn as is not an SVG.' : 'Nothing was drawn.');
  const width = widthOf(inline);
  return `<figure${width ? ` style="--width:${width}px"` : ''}>${caption}${inline}</figure>`;
}

/** The width a drawing was made for: on a phone it shrinks only as far as its words can be read, and scrolls from there. */
function widthOf(svg: string): number | undefined {
  const mark = /^<svg(?:"[^"]*"|'[^']*'|[^"'>])*>/i.exec(svg)?.[0] ?? '';
  const width = Number(/\swidth=["'](\d+(?:\.\d+)?)(?:px)?["']/.exec(mark)?.[1] ?? /\sviewBox=["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)/.exec(mark)?.[1]);
  return width > 0 ? Math.round(width) : undefined;
}

/**
 * Makes one HTML file of a report: no script, nothing to fetch, the same text always giving the same file. It shows what
 * `<u-report-viewer>` shows.
 */
export async function renderReport(report: Report | string, options: StaticOptions = {}): Promise<string> {
  const { title, period, made, state, problems, sources, body } = typeof report === 'string' ? readReport(report) : report;
  const { draw = {}, onUndrawn, locale = 'en', image } = options;
  const own: Record<string, Record<ReportMessageKey, string>> = WORDS;
  const word = (key: ReportMessageKey, values: Record<string, string> = {}) =>
    escape((options.words?.[key] ?? own[new Intl.Locale(locale).language]?.[key] ?? WORDS.en[key]).replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole));

  const failed = state === 'failed';
  const { value, citations } = readBody(body, title, sources);
  let drawings = 0;
  const { html, headings } = failed ? { html: '', headings: [] } : await toHtml(value, {
    citations,
    cite: (source) => `<sup class="cite"><a href="#${sourceId(source)}" title="${escape(sources[source].title)}">[${source + 1}]</a></sup>`,
    image: (src) => image?.(src) ?? (DATA_IMAGE.test(src.trim()) ? src.trim() : undefined),
    fence: async (lang, text) => {
      if (!Object.hasOwn(draw, lang)) return undefined;
      try {
        const drawing = await draw[lang](text);
        return `${figure(drawing ?? '', () => `d${++drawings}-`)}\n`;
      } catch (reason) {
        onUndrawn?.(lang, reason);
        return codeBlock(text);
      }
    },
  });

  const reasons = problems.length ? `<ul>${problems.map(({ text }) => `<li>${escape(text)}</li>`).join('')}</ul>` : '';
  const facts = [
    period && `<span>${escape(periodText(period, locale))}</span>`,
    made && `<time datetime="${escape(made)}">${word(failed ? 'tried' : 'made', { when: momentText(made, locale) })}</time>`,
    !failed && sources.length && `<a href="#sources.">${word('sourceCount', { count: String(sources.length) })}</a>`,
  ].filter(Boolean).join('\n');
  const entries = contentsOf(headings).filter(({ id }) => id !== '');
  const top = Math.min(...entries.map(({ level }) => level));
  const contents = entries.length === 0 ? '' : `<nav class="contents" aria-labelledby="contents."><h2 id="contents.">${word('contents')}</h2>
<ul>${entries.map(({ level, id, text }) => `<li${level > top ? ' class="sub"' : ''}><a href="#${escape(id)}">${escape(text)}</a></li>`).join('\n')}</ul></nav>`;
  const list = failed || sources.length === 0 ? '' : `<section class="sources" aria-labelledby="sources."><h2 id="sources.">${word('sources')}</h2>
<ol>${sources.map(({ title: name, url, note }, i) => {
    const href = safeUrl(url);
    return `<li id="${sourceId(i)}">${href ? `<a href="${escape(href)}" rel="noopener noreferrer">${escape(name)}</a>` : escape(name)}${note ? `<small>${escape(note)}</small>` : ''}</li>`;
  }).join('\n')}</ol></section>`;

  // Nothing here runs or loads. The policy says so to the browser as well, whatever a drawing brought along.
  const policy = `default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:${image ? ' https: http: file:' : ''}; base-uri 'none'; form-action 'none'`;
  return `<!doctype html>
<html lang="${escape(locale)}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main class="page${contents ? ' listed' : ''}">
<header><h1>${escape(title)}</h1>
${facts ? `<div class="facts">${facts}</div>` : ''}</header>
${contents}
<div class="text">
${failed ? `<div class="instead"><h2>${word('failedTitle')}</h2>${reasons}</div>` : `${state === 'flawed' ? `<div class="note" role="note"><b>${word('flawedNote')}</b>${reasons}</div>\n` : ''}<div class="body">
${html}</div>
${list}`}
</div>
</main>
</body>
</html>
`;
}
