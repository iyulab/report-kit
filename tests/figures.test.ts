import { beforeAll, expect, it, vi } from 'vitest';
import { checkReport, demoteBlocks, type Report } from '../src/index.js';
import { renderReport } from '../src/static.js';
import { loadFigures, type Figures } from '../src/figures.js';
import { findFences } from '../src/fences.js';
import { FIGURES } from './figure-samples.js';

let figures: Figures;
beforeAll(async () => { figures = await loadFigures(undefined, { locale: 'ko' }); });

const report = (body: string): Report => ({ title: 'T', state: 'ready', problems: [], sources: [], extra: {}, body });
const fence = (lang: string, body: string | object) => `\`\`\`${lang}\n${typeof body === 'string' ? body : JSON.stringify(body)}\n\`\`\``;
const page = async (body: string) => {
  const onUndrawn = vi.fn();
  const html = await renderReport(report(body), { draw: figures.draw, onUndrawn });
  return { html, body: html.slice(html.indexOf('<div class="body">')), onUndrawn };
};

it('draws every kind of figure without a browser, the same each time', async () => {
  const { html, onUndrawn } = await page(FIGURES);
  expect(onUndrawn).not.toHaveBeenCalled();
  expect(html.match(/<svg/g)).toHaveLength(5);
  expect(html).not.toContain('<pre>');
  expect(html).not.toMatch(/<script|<link|@import|<foreignObject/i);
  expect((await page(FIGURES)).html).toBe(html);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
  expect(new Set(ids).size).toBe(ids.length);
});

it('passes what it draws and nothing else', () => {
  expect(checkReport(FIGURES, { fences: figures.fences })).toEqual([]);
  const wrong = [
    fence('mermaid', 'flowchart LR\n A-->'), fence('declart', { kind: 'flow' }), fence('u-scene', { preset: 'nothing' }), fence('u-widget', { widget: 'form', data: {} }),
    fence('u-widget', { widget: 'chart.bar', data: [] , mapping: { x: 'a', y: 'b' } }), fence('declart', 'not json'),
  ].join('\n\n');
  const found = checkReport(wrong, { fences: figures.fences });
  expect(found.map(({ code, text }) => `${code} ${text.split(':')[0]}`)).toEqual(['mermaid', 'declart', 'u-scene', 'u-widget', 'u-widget', 'declart'].map((lang) => `bad-block ${lang}`));
  expect(found.every(({ text }) => !text.includes('\n'))).toBe(true);
  expect(found[0].text).toContain('Expected a node id');
  expect(findFences(demoteBlocks(wrong, figures.fences)).every(({ lang }) => lang === 'json')).toBe(true);
});

it('teaches the model only what passes', () => {
  const taught = findFences(figures.prompt).filter(({ lang }) => lang !== 'json');
  expect(taught.map(({ lang }) => lang)).toEqual(['u-widget', 'declart', 'mermaid', 'u-scene']);
  expect(checkReport(figures.prompt, { fences: figures.fences })).toEqual([]);
});

it('loads and teaches only the figures that were named', async () => {
  const some = await loadFigures(['mermaid', 'u-widget']);
  expect(Object.keys(some.draw)).toEqual(['u-widget', 'mermaid']);
  expect(some.prompt).not.toMatch(/declart|u-scene/);
  await expect(loadFigures(['chart' as 'mermaid'])).rejects.toThrow('there is no figure "chart"');
});

it('puts what a widget says in a table when it is not a chart', async () => {
  const { body } = await page(FIGURES);
  expect(body).toContain('<figure><table><tbody><tr><th scope="row">진동</th><td>7.2\u00a0mm/s</td><td>▲ +12.5%</td></tr><tr><th scope="row">멈춘 시간</th><td>6시간</td><td></td></tr>');
  expect(body).toContain('<figcaption>진행</figcaption><table><tbody><tr><th scope="row">부품 확인</th><td>마침</td></tr>');
  const state = await page(fence('u-widget', { widget: 'status', data: [{ label: 'P1', value: 'Stopped', tone: 'alarm' }, { label: 'P2', tone: 'ok' }] }));
  expect(state.body).toMatch(/P1<\/th><td>\S+ Stopped<\/td><\/tr><tr><th scope="row">P2<\/th><td>\S+ \S+<\/td>/);
  const rows = await page(fence('u-widget', { widget: 'table', columns: [{ field: 'n', label: 'Name' }, { field: 'v', label: 'Value', format: 'number' }], data: [{ n: 'a', v: 12345, hidden: 1 }] }));
  expect(rows.body).toContain('<thead><tr><th scope="col">Name</th><th scope="col">Value</th></tr></thead><tbody><tr><th scope="row">a</th><td>12,345</td></tr></tbody>');
  const nested = await page(fence('u-widget', { widget: 'compose', title: 'All', children: [{ widget: 'metric', data: { label: 'a', value: 1 } }, { widget: 'chart.bar', data: [{ x: 'p', y: 1 }], mapping: { x: 'x', y: 'y' } }] }));
  expect(nested.body).toMatch(/^<div class="body">\n<figure><figcaption>All<\/figcaption><figure><table>.*<\/table><\/figure><figure style="--width:720px"><svg/);
});

it('lets nothing out of a label', async () => {
  const bad = '"><script>alert(1)</script><img src=x onerror=alert(1)>';
  const { html, onUndrawn } = await page([
    fence('mermaid', 'flowchart LR\n A["#quot;&gt;<script>alert(1)</script><img src=https://example.com/x onerror=alert(1)>"] --> B\n click A "javascript:alert(1)"\n click B href "https://example.com"'),
    fence('mermaid', '---\nconfig:\n  securityLevel: loose\n  fontFamily: "x;background:url(https://example.com/c)"\n---\nsequenceDiagram\n A->>B: <img src=x onerror=alert(1)>\n link A: x @ https://example.com'),
    fence('declart', { kind: 'flow', title: bad, items: [{ label: bad }, { label: 'b' }] }),
    fence('u-widget', { widget: 'chart.bar', title: bad, data: [{ x: bad, y: 1 }], mapping: { x: 'x', y: 'y' } }),
    fence('u-widget', { widget: 'metric', title: bad, data: { label: bad, value: bad, unit: bad } }),
    fence('u-scene', { preset: 'angle', title: bad, rays: [{ angleDeg: 30, label: bad }], baselineLabel: bad }),
  ].join('\n\n'));
  expect(onUndrawn.mock.calls.map(([lang, reason]) => `${lang}: ${reason}`)).toEqual([]);
  const marks = [...html.matchAll(/<[a-zA-Z](?:"[^"]*"|'[^']*'|[^"'>])*>/g)].map(([mark]) => mark);
  expect(marks.filter((mark) => /^<(script|img|a|image|foreignObject)[\s>]/i.test(mark))).toEqual([]);
  expect(marks.filter((mark) => /\son\w+=/i.test(mark.replace(/"[^"]*"/g, '""')))).toEqual([]);
  expect(marks.filter((mark) => /url\(\s*["']?https?:|href="https?:/i.test(mark))).toEqual([]);
});

it('names a picture that has no title by its words', () => {
  const drawing = figures.draw.mermaid('flowchart LR\n A["a #quot;b#quot; & c"] --> B');
  expect(drawing).toMatch(/^<svg aria-label="flowchart[^"]*: [^"]*B/);
});

it('keeps the dates of a gantt apart', () => {
  const drawing = figures.draw.mermaid('gantt\n dateFormat YYYY-MM-DD\n section s\n a :2026-01-01, 13d') as string;
  expect(drawing.match(/class="tick"/g)).toHaveLength(14);
  const at = [...drawing.matchAll(/<text x="([\d.]+)"[^>]*>2026-/g)].map(([, x]) => Number(x));
  expect(at.length).toBeGreaterThan(3);
  at.slice(1).forEach((x, i) => expect(x - at[i]).toBeGreaterThan(60));
});
