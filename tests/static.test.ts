import { expect, it, vi } from 'vitest';
import { readReport, writeReport, type Report } from '../src/index.js';
import { renderReport, type StaticOptions } from '../src/static.js';
import { documentOf } from './samples.js';

const page = (body: string, set: Partial<Report> = {}, options?: StaticOptions) => renderReport({ title: 'T', state: 'ready', problems: [], sources: [], extra: {}, body, ...set }, options);
const bodyOf = (html: string) => /<div class="body">\n([^]*?)<\/div>\n(?:<section class="sources"|\n<\/div>\n<\/main>)/.exec(html)![1].trim();
const drawnBody = async (body: string, set?: Partial<Report>, options?: StaticOptions) => bodyOf(await page(body, set, options));
const SOURCES = [{ title: 'A "b"', url: 'https://example.com/a?x=1&y=2', note: '<i>' }, { title: 'B', url: 'javascript:alert(1)' }];
const ISSUE = { issue: '2026-12-20', period: { from: '2026-12-14', to: '2026-12-20' }, state: 'ready' as const };

it('is one whole file: nothing to run, nothing to fetch, the same each time', async () => {
  const html = await renderReport(documentOf(ISSUE), { locale: 'ko' });
  expect(html).toBe(await renderReport(readReport(documentOf(ISSUE)), { locale: 'ko' }));
  expect(html).toMatch(/^<!doctype html>\n<html lang="ko">/);
  expect(html).not.toMatch(/<script|<link|\son\w+=|\ssrc=|url\(|@import/i);
  expect(html).toContain("default-src 'none'");
  expect(html).toContain('<title>주간 설비 점검</title>');
  expect(html.match(/<h1/g)).toHaveLength(1);
  expect(html).toContain('2026년 12월 14일');
  expect(html).toContain('출처 3개');
});

it('says a time as the writer’s clock did, wherever the server stands', async () => {
  const made = await page('x', { made: '2026-12-21T06:00:12+09:00' });
  expect(made).toMatch(/<time datetime="2026-12-21T06:00:12\+09:00">Made December 21, 2026 at 6:00\sAM GMT\+9<\/time>/);
  expect(await page('x', { made: '2026-12-21' })).toContain('Made December 21, 2026<');
  expect(await page('x', { made: '2026-12-21T06:00Z' })).toMatch(/6:00\sAM UTC</);
  const period = async (from: string, to: string) => /<span>(.*?)<\/span>/.exec(await page('x', { period: { from, to } }))![1].replace(/\s/g, ' ');
  expect(await period('2026-12-14', '2026-12-20')).toBe('December 14 – 20, 2026');
  expect(await period('2026-12-20', '2026-12-20')).toBe('December 20, 2026');
  expect(await period('2026-12-20', '2026-12-21T06:00+09:00')).toBe('December 20, 2026 – December 21, 2026 at 6:00 AM GMT+9');
  expect(await period('2026-12-21', '2026-12-20')).toBe('December 21, 2026 – December 20, 2026');
});

it('leads from a citation to its source', async () => {
  const html = await page('Up[1], **a**[2]입니다 [9] `x[1]`', { sources: SOURCES });
  expect(bodyOf(html)).toBe('<p>Up<sup class="cite"><a href="#source.1" title="A &quot;b&quot;">[1]</a></sup>, <strong>a</strong><sup class="cite"><a href="#source.2" title="B">[2]</a></sup>입니다 [9] <code>x[1]</code></p>');
  expect(html).toContain('<li id="source.1"><a href="https://example.com/a?x=1&amp;y=2" rel="noopener noreferrer">A &quot;b&quot;</a><small>&lt;i&gt;</small></li>');
  expect(html).toContain('<li id="source.2">B</li>');
});

it('keeps a citation out of the attribute it was written in', async () => {
  expect(await drawnBody('[a](https://example.com "t [1]") ![b [1]](https://example.com/i.png)', { sources: SOURCES })).toMatch(
    /^<p><a href="https:\/\/example\.com" title="t ">a<\/a><sup.*?<\/sup> <a href="https:\/\/example\.com\/i\.png">b <\/a><sup.*?<\/sup><\/p>$/);
});

it('runs nothing a text brings along', async () => {
  const html = await page([
    '<script>alert(1)</script>', '<img src=x onerror=alert(1)> and <b>b</b>', '[a](javascript:alert(1)) [b](java&#10;script:alert(1)) [c](data:text/html,x)',
    '![a](javascript:alert(1)) ![b"onerror="x](https://example.com/"onerror="x)', '| <img src=x onerror=alert(1)> |\n|---|\n| [a](vbscript:x) |',
    '```"><script>\n</code></pre><script>\n```', '# <img src=x onerror=alert(1)>', '[x](https://example.com "\\"><script>")',
  ].join('\n\n'), { title: '</title><script>', made: undefined, sources: [{ title: '"><script>', note: '<script>' }], state: 'flawed', problems: [{ code: 'x', text: '<script>' }] });
  expect(html).not.toMatch(/<script|<img|<b>b/i);
  // What is left of the split scheme is an address on this very page's side, not a scheme.
  expect([...html.matchAll(/href="([^"]*)"/g)].map(([, href]) => href).filter((href) => /^\s*[a-z][a-z0-9+.-]*:/i.test(href) && !href.startsWith('https://example.com'))).toEqual([]);
  expect(html).not.toMatch(/<[^>]*\sonerror=/);
});

it('reads a text the way the viewer does', async () => {
  expect(await drawnBody('a\nb 10~20, 3~5 ~~gone~~')).toBe('<p>a<br>b 10~20, 3~5 <del>gone</del></p>');
  expect(await drawnBody('**`a.txt`**입니다')).toBe('<p><strong><code>a.txt</code></strong>입니다</p>');
  expect(await drawnBody('from $5 to $10')).toBe('<p>from $5 to $10</p>');
  expect(await drawnBody('so $x^2$.')).toMatch(/^<p>so <span class="katex"><math[^]*<\/math><\/span>\.<\/p>$/);
  expect(await drawnBody('| a | b |\n|---|--:|\n| *1* | 2 |')).toContain('<tr><td><em>1</em></td><td class="right">2</td></tr>');
});

it('gives headings a name to be led to, and lists them from three on', async () => {
  const html = await page('## 다음 주\n\n## 다음 주\n\n### `a` & **b**\n\n#### deep\n\n[go](#다음-주-1) [gone](#nowhere)');
  expect(html).toContain('<h2 id="다음-주-1">');
  expect(html).toContain('<a href="#다음-주-1">go</a>');
  expect(html).toContain('<a href="#nowhere">gone</a>');
  expect([...html.matchAll(/<li(?: class="sub")?><a href="#(.*?)">(.*?)<\/a>/g)].map(([, id, text]) => [id, text])).toEqual([['다음-주', '다음 주'], ['다음-주-1', '다음 주'], ['a--b', 'a &amp; b']]);
  expect(await page('## a\n\n## b')).not.toContain('class="contents"');
});

it('draws a fence with what it is given, also inside a list, and shows the text of one it cannot', async () => {
  const onUndrawn = vi.fn();
  const draw: StaticOptions['draw'] = {
    good: async (text) => ({ svg: `<?xml version="1.0"?>\n<svg id="s"><text>${text.length}</text></svg>\n`, caption: 'A < B' }),
    bad: () => { throw new Error('no'); }, none: () => undefined, page: () => '<p>x</p>',
  };
  const html = await drawnBody('- a\n\n  ```good\n  abc\n  ```\n\n```BAD\n<x>\n```\n\n```none\n1\n```\n\n```page\n2\n```\n\n```constructor\n3\n```', {}, { draw, onUndrawn });
  expect(html).toContain('<figure><figcaption>A &lt; B</figcaption><svg id="d1-s"><text>3</text></svg></figure>');
  expect(html).toContain('<pre><code>&lt;x&gt;</code></pre>');
  expect(html.match(/<pre>/g)).toHaveLength(4);
  expect(onUndrawn.mock.calls.map(([lang, reason]) => [lang, reason.message])).toEqual([['bad', 'no'], ['none', 'Nothing was drawn.'], ['page', 'What it was drawn as is not an SVG.']]);
});

it('keeps the names inside two drawings apart, and their words as they are', async () => {
  const svg = '<svg aria-labelledby="t c"><style>#c.on{fill:url(#c)} .a{color:#abc}</style><title id="t">#c</title><clipPath id="c"/><g clip-path="url(#c)" style=\'mask:url("#c")\'><use xlink:href="#c"/><path fill="#abc" d="M0 0"/></g></svg>';
  const html = await drawnBody('```x\n```\n\n```x\n```', {}, { draw: { x: () => svg } });
  for (const p of ['d1-', 'd2-']) {
    expect(html).toContain(`<svg aria-labelledby="${p}t ${p}c"><style>#${p}c.on{fill:url(#${p}c)} .a{color:#abc}</style><title id="${p}t">#c</title><clipPath id="${p}c"/><g clip-path="url(#${p}c)" style='mask:url("#${p}c")'><use xlink:href="#${p}c"/><path fill="#abc" d="M0 0"/></g></svg>`);
  }
});

it('fetches no image unless the app says where from', async () => {
  const text = '![a](https://example.com/a.png) ![b](data:image/png;base64,AAAA)';
  expect(await drawnBody(text)).toBe('<p><a href="https://example.com/a.png">a</a> <img src="data:image/png;base64,AAAA" alt="b"></p>');
  expect(await drawnBody(text, {}, { image: (src) => (src.endsWith('a.png') ? 'data:image/png;base64,BBBB' : undefined) })).toContain('<img src="data:image/png;base64,BBBB" alt="a">');
});

it('says why an issue could not be made, and what is wrong with a flawed one', async () => {
  const problems = [{ code: 'open-fence', text: 'It stops in a table.' }];
  const failed = await renderReport(writeReport({ title: 'T', issue: '1', made: '2026-12-21', state: 'failed', problems, body: '' }));
  expect(failed).toContain('<div class="instead"><h2>This issue could not be made</h2><ul><li>It stops in a table.</li></ul></div>');
  expect(failed).toContain('Tried December 21, 2026');
  expect(failed).not.toContain('class="body"');
  expect(await page('text', { state: 'flawed', problems })).toContain('<li>It stops in a table.</li></ul></div>\n<div class="body">');
});

it('speaks the language it is asked to', async () => {
  expect(await page('x', { sources: SOURCES }, { locale: 'ko-KR' })).toContain('<h2 id="sources.">출처</h2>');
  expect(await page('x', { sources: SOURCES }, { locale: 'de', words: { sources: 'Quellen', sourceCount: '{count} Quellen' } })).toMatch(/2 Quellen[^]*>Quellen</);
});
