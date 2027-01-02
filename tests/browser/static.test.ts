import { beforeEach, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import '@iyulab/components/styles/tokens.css';
import { Locale } from '@iyulab/components/utilities/locale';
import { renderReport } from '../../src/static.js';
import { UReportViewer } from '../../src/viewer.js';
import { documentOf } from '../samples.js';

const ISSUE = { issue: '2026-12-20', period: { from: '2026-12-14', to: '2026-12-20' }, state: 'ready' as const };
const TEXTS = {
  sample: undefined,
  lines: 'a\nb 10~20, 3~5 ~~gone~~ **`a.txt`**입니다 *it* from $5 to $10 so $x^2$.\n\n$$\ny = \\frac{1}{2}\n$$\n\n---\n\n> quote\n> more[1]',
  lists: '- a\n  - b\n\n    text\n- [x] done\n- [ ] open\n\n3. three\n4. four[2]\n\n   ```js\n   let a = "<b>"; // [1]\n   ```',
  untrusted: '<b>raw</b> and\n\n<div onclick=x>\n*block*\n</div>\n\n[a](javascript:x) [b](https://example.com/?a=1&b=2 "t") https://example.com/auto &amp; &lt;i&gt; \\*esc\\*',
  tables: '| a | *b* |\n|:-:|--:|\n| `x|y` | 1[1] |\n| <b>r</b> | [l](https://example.com) |\n\nafter',
  headings: '# One\n\n## `Two` & *more* $x$ [1]\n\nSetext\n===\n\n#### deep',
};

/** What a reader gets, block by block: the kind of each piece and its words. */
function told(root: ParentNode): string[] {
  const out: string[] = [];
  const clean = (node: Element) => {
    const copy = node.cloneNode(true) as Element;
    copy.querySelectorAll('.new-tab-hint, sup.cite, u-ref-tag, annotation, ul, ol, pre, u-code-block').forEach((one) => one.remove());
    return copy.textContent!.replace(/\s+/g, ' ').trim();
  };
  const visit = (node: Element) => {
    const name = node.localName;
    if (name === 'u-code-block' || name === 'pre') { out.push(`code ${node.textContent!.trim()}`); return; }
    if (name === 'u-table-block') { visitAll(node.shadowRoot!); return; }
    if (/^(h\d|p|li|blockquote|td|th|strong|em|del|code|a|br|hr|input|math)$/.test(name) && !node.closest('sup.cite')) {
      out.push([name, clean(node), name === 'a' && node.getAttribute('href'), name === 'input' && (node as HTMLInputElement).checked].filter((x) => x !== false && x !== '').join(' '));
    }
    visitAll(node);
  };
  const visitAll = (parent: ParentNode) => { for (const child of parent.children) visit(child); };
  visitAll(root);
  return out;
}

beforeEach(async () => {
  Locale.set('en');
  document.body.innerHTML = '';
  await page.viewport(1440, 900);
});

it.each(Object.entries(TEXTS))('tells what the viewer tells: %s', async (_name, body) => {
  const text = documentOf(ISSUE, body);
  const viewer = new UReportViewer();
  viewer.text = text;
  viewer.style.height = '800px';
  document.body.append(viewer);
  const still = new DOMParser().parseFromString(await renderReport(text), 'text/html');
  const expected = told(still.querySelector('.body')!);
  expect(expected.length).toBeGreaterThan(3);
  await expect.poll(() => { const block = viewer.shadowRoot?.querySelector('u-marked-block'); return block?.shadowRoot ? told(block.shadowRoot) : []; }, { timeout: 5000 }).toEqual(expected);
  // the table of contents and the sources too
  const words = (root: ParentNode, css: string) => [...root.querySelectorAll(css)].map((one) => one.textContent!.trim());
  await expect.poll(() => words(viewer.shadowRoot!, '.contents.wide li')).toEqual(words(still, '.contents li'));
  expect(words(viewer.shadowRoot!, '.sources li')).toEqual(words(still, '.sources li'));
  expect([...viewer.shadowRoot!.querySelectorAll('.sources a')].map((a) => a.getAttribute('href'))).toEqual([...still.querySelectorAll('.sources a')].map((a) => a.getAttribute('href')));
});

async function open(html: string, width: number): Promise<Document> {
  const frame = document.createElement('iframe');
  frame.style.cssText = `width:${width}px;height:800px;border:0`;
  frame.srcdoc = html;
  const loaded = new Promise((done) => { frame.onload = done; });
  document.body.append(frame);
  await loaded;
  return frame.contentDocument!;
}

it('stands in a window of any width without a side scroll, with its contents beside the text when there is room', async () => {
  const draw = { chart: () => '<svg width="900" height="300" viewBox="0 0 900 300"><rect width="900" height="300"/></svg>' };
  const html = await renderReport(documentOf(ISSUE, `${'## a\n\ntext\n\n'.repeat(4)}| a | b | c |\n|---|---|---|\n| ${'긴말 '.repeat(30)} | ${'w'.repeat(200)} | c |\n\n\`\`\`chart\n\`\`\`\n\n\`\`\`\n${'x'.repeat(400)}\n\`\`\``), { draw });
  for (const width of [390, 800, 1400]) {
    const doc = await open(html, width);
    expect(doc.documentElement.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
    const [nav, main, svg] = ['.contents', '.text', 'figure svg'].map((css) => doc.querySelector(css)!.getBoundingClientRect());
    expect(nav.left >= main.right, `${width}`).toBe(width === 1400);
    expect(nav.top).toBeGreaterThan(doc.querySelector('h1')!.getBoundingClientRect().top - 40);
    if (width < 1400) expect(nav.top).toBeGreaterThanOrEqual(doc.querySelector('header')!.getBoundingClientRect().bottom);
    // No smaller than its words can be read at: from there it scrolls in its own place.
    expect(svg.width).toBeCloseTo(Math.max(main.width, 720), 0);
    expect(doc.querySelector('figure')!.getBoundingClientRect().width).toBeLessThanOrEqual(main.width);
    expect(Math.abs(svg.width / svg.height - 3)).toBeLessThan(0.05);
  }
});

it('runs nothing even when a drawing brings a script, and keeps its own look', async () => {
  const html = await renderReport(documentOf(ISSUE, 'text\n\n```x\n```'), { draw: { x: () => '<svg onload="parent.ran=1"><script>parent.ran=1</script></svg>' } });
  const doc = await open(html, 800);
  await new Promise((done) => setTimeout(done, 100));
  expect((window as { ran?: number }).ran).toBeUndefined();
  expect(doc.querySelector('svg script')).toBeTruthy();
  expect(doc.defaultView!.getComputedStyle(doc.querySelector('header h1')!).fontSize).toBe('28px');
});
