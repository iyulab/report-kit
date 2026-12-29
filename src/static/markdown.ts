import { Marked, Parser, Tokenizer, type Token, type Tokens } from 'marked';
import { cjkFriendlyEmphasis } from '@iyulab/chat-components/dist/utilities/cjkFriendlyEmphasis.js';
import { markedKatex, type KatexRenderer } from '@iyulab/chat-components/dist/utilities/markedKatex.js';
import { extractRefPlaceholders, stripRefPlaceholders } from '@iyulab/chat-components/dist/utilities/HtmlPlaceholder.js';
import { escapeHtmlText, sanitizeHref } from '@iyulab/chat-components/dist/utilities/sanitizers.js';
import { slugOf } from '@iyulab/chat-components/dist/utilities/inPageLinks.js';
import type { Citation } from '../body.js';

/** A heading of the text, for a table of contents. */
export interface Heading {
  level: number;
  text: string;
  id: string;
}

export interface MarkdownOptions {
  citations: readonly Citation[];
  /** What stands in the place of a citation. */
  cite: (source: number) => string;
  /** What stands in the place of a fence; `undefined` leaves it as code. */
  fence: (lang: string, body: string) => Promise<string | undefined>;
  /** The address an image is shown from; `undefined` leaves a link with its words. */
  image: (src: string) => string | undefined;
}

const MARKED = /\uE000(\d+)\uE001/g;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

/** The words of a piece of HTML this module wrote. */
const wordsOf = (html: string): string => stripRefPlaceholders(html).replace(/<annotation[^]*?<\/annotation>/g, '').replace(/<[^>]*>/g, '')
  .replace(/&(amp|lt|gt|quot|#39);/g, (_whole, name: string) => ENTITIES[name]).trim();

const attribute = (value: string): string => escapeHtmlText(value);

/**
 * The text as HTML that needs nothing else, read by the rules the viewer reads it by — a line break in the source is a line break, one
 * tilde is not a strikethrough, HTML in the text is text. `tests/browser/static.test.ts` holds the two next to each other.
 */
export async function toHtml(text: string, { citations, cite, fence, image }: MarkdownOptions): Promise<{ html: string; headings: Heading[] }> {
  // Letters of no meaning in markdown keep the places of the citations while the text is read.
  const places = citations.map(({ at }) => at);
  let value = '';
  [0, ...places].forEach((from, i) => {
    if (i > 0) value += `\uE000${i - 1}\uE001`;
    value += text.slice(from, places[i] ?? text.length).replace(/[\uE000\uE001]/g, '');
  });

  const katex: KatexRenderer | undefined = value.includes('$') ? await import('katex').then((module) => module.default, () => undefined) : undefined;
  const drawn = new Map<Token, string>();
  const named = new Map<Token, Heading>();
  const ids = new Set<string>();
  const inline = (tokens: Token[]): string => Parser.parseInline(tokens, parser.defaults);

  const parser = new Marked({
    gfm: true,
    breaks: true,
    renderer: {
      heading(token) {
        const heading = named.get(token);
        return `<h${token.depth}${heading?.id ? ` id="${attribute(heading.id)}"` : ''}>${inline(token.tokens)}</h${token.depth}>\n`;
      },
      code: (token) => drawn.get(token) ?? codeBlock(stripRefPlaceholders(token.text)),
      codespan(token) {
        const [words, refs] = extractRefPlaceholders(token.text);
        return `<code>${escapeHtmlText(words)}</code>${refs}`;
      },
      html(token: Tokens.HTML | Tokens.Tag) {
        const words = escapeHtmlText(token.text);
        return 'block' in token && token.block ? `<p>${words.trim()}</p>\n` : words;
      },
      link(token) {
        const [href, inHref] = extractRefPlaceholders(token.href);
        const [title, inTitle] = extractRefPlaceholders(token.title ?? '');
        return `<a href="${attribute(targetOf(href))}"${title ? ` title="${attribute(title)}"` : ''}>${inline(token.tokens)}</a>${inHref}${inTitle}`;
      },
      image(token) {
        const [href, inHref] = extractRefPlaceholders(token.href);
        const [alt, inAlt] = extractRefPlaceholders(token.text);
        const [title, inTitle] = extractRefPlaceholders(token.title ?? '');
        const src = image(href);
        const refs = inHref + inAlt + inTitle;
        if (src !== undefined) return `<img src="${attribute(src)}" alt="${attribute(alt)}"${title ? ` title="${attribute(title)}"` : ''}>${refs}`;
        const target = sanitizeHref(href);
        const words = escapeHtmlText(alt || title || target);
        return (target === '#' ? words : `<a href="${attribute(target)}">${words}</a>`) + refs;
      },
      table(token) {
        const cell = (tag: 'th' | 'td') => ({ tokens, align }: Tokens.TableCell) => `<${tag}${align ? ` class="${align}"` : ''}>${inline(tokens)}</${tag}>`;
        const rows = token.rows.map((row) => `<tr>${row.map(cell('td')).join('')}</tr>`).join('\n');
        return `<div class="table"><table>\n<thead><tr>${token.header.map(cell('th')).join('')}</tr></thead>\n<tbody>${rows}</tbody>\n</table></div>\n`;
      },
    },
  })
    .use({
      tokenizer: {
        del(src, maskedSrc, prevChar) {
          const token = Tokenizer.prototype.del.call(this, src, maskedSrc, prevChar);
          return token?.raw.startsWith('~~') ? token : undefined;
        },
      },
    })
    .use(cjkFriendlyEmphasis())
    .use(markedKatex(() => katex, { output: 'mathml' }));

  /** A link to a heading of this text goes to it by the viewer's rule; any other address only loses a scheme that runs something. */
  const targetOf = (href: string): string => {
    const target = sanitizeHref(href);
    if (!target.startsWith('#')) return target;
    let name = target.slice(1);
    try { name = decodeURIComponent(name); } catch { /* a stray % is meant as it is written */ }
    const slug = slugOf(name);
    return ids.has(slug) ? `#${slug}` : target;
  };

  const tokens = parser.lexer(value);
  const waiting: Promise<void>[] = [];
  const found: Token[] = [];
  parser.walkTokens(tokens, (token) => {
    if (token.type === 'heading') found.push(token);
    if (token.type !== 'code' || !token.lang) return;
    const lang = String(token.lang).trim().split(/\s/)[0].toLowerCase();
    waiting.push(fence(lang, stripRefPlaceholders(token.text)).then((html) => { if (html !== undefined) drawn.set(token, html); }));
  });
  const taken = new Map<string, number>();
  for (const token of found as Tokens.Heading[]) {
    const words = wordsOf(inline(token.tokens));
    const slug = slugOf(words);
    const nth = taken.get(slug) ?? 0;
    taken.set(slug, nth + 1);
    const id = slug && nth ? `${slug}-${nth}` : slug;
    if (id) ids.add(id);
    named.set(token, { level: token.depth, text: words, id });
  }
  await Promise.all(waiting);

  const html = parser.parser(tokens).replace(MARKED, (_whole, i: string) => cite(citations[Number(i)].source));
  return { html, headings: [...named.values()] };
}

export const codeBlock = (text: string): string => `<pre><code>${escapeHtmlText(text)}</code></pre>\n`;
