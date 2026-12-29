import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@iyulab/components/styles/tokens.css';
import { Locale } from '@iyulab/components/utilities/locale';
import { UReportViewer } from '../../src/viewer.js';
import { BODY, documentOf, issues } from '../samples.js';

beforeEach(async () => {
  Locale.set('en');
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  await page.viewport(1440, 800);
});

const LIST = issues(9);
async function mount(set: Partial<UReportViewer> = {}, width = 1400): Promise<UReportViewer> {
  const place = document.createElement('div');
  place.style.cssText = `width:${width}px;height:700px`;
  const el = new UReportViewer();
  Object.assign(el, set.text === undefined ? { issues: LIST, load: async (key: string) => documentOf(LIST.find((one) => one.issue === key)!) } : {}, set);
  place.append(el);
  document.body.append(place);
  await el.updateComplete;
  return el;
}
const $ = <T extends HTMLElement>(el: UReportViewer, css: string) => el.shadowRoot!.querySelector<T>(css);
const $$ = (el: UReportViewer, css: string) => [...el.shadowRoot!.querySelectorAll<HTMLElement>(css)];
const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim();
const drawn = (el: UReportViewer, words: string) => expect.poll(() => $(el, 'u-marked-block')?.shadowRoot?.textContent ?? '').toContain(words);

describe('u-report-viewer', () => {
  it('opens the newest issue, whatever order the list came in', async () => {
    const el = await mount({ issues: [...LIST].reverse() });
    await drawn(el, '베어링');
    expect(text($(el, 'h1'))).toBe('주간 설비 점검');
    expect(text($(el, '.issues.wide [aria-current]'))).toContain('December 14 – 20');
    expect($$(el, '.issues.wide .issue').length).toBe(9);
    expect($$(el, '.issues.wide .issue small').map(text)).toEqual(['Not made', 'Flawed']);
    // the title is not said twice
    expect($(el, 'u-marked-block')!.shadowRoot!.querySelector('h1')).toBeNull();
  });

  it('choosing one opens it, says so, and an answer that comes late does not replace it', async () => {
    const answers = new Map<string, (text: string) => void>();
    const signals = new Map<string, AbortSignal>();
    const el = await mount({ load: (key, signal) => new Promise((done) => { answers.set(key, done); signals.set(key, signal); }) });
    const chosen = vi.fn();
    el.addEventListener('issue-change', (e) => chosen(e.detail.issue));
    expect($(el, '[role=status]')).toBeTruthy();
    $$(el, '.issues.wide .issue')[1].click();
    await el.updateComplete;
    expect(chosen.mock.calls).toEqual([[LIST[1].issue]]);
    expect(el.issue).toBe(LIST[1].issue);
    expect(signals.get(LIST[0].issue)!.aborted).toBe(true);
    answers.get(LIST[1].issue)!(documentOf(LIST[1], 'second'));
    answers.get(LIST[0].issue)!(documentOf(LIST[0], 'first'));
    await drawn(el, 'second');
  });

  it('an issue that could not be made says why and leads to the last readable one', async () => {
    const el = await mount({ issue: LIST[3].issue });
    await expect.poll(() => text($(el, '.instead'))).toContain('끊겼습니다');
    expect($(el, 'u-marked-block')).toBeNull();
    expect($(el, 'u-icon-button[name=print]')!.hasAttribute('disabled')).toBe(true);
    $(el, '.instead u-button')!.click();
    await drawn(el, '베어링');
    expect(el.issue).toBe(LIST[4].issue);
  });

  it('a flawed one is read, with what is wrong above it', async () => {
    const el = await mount({ issue: LIST[6].issue });
    await drawn(el, '베어링');
    expect(text($(el, '[role=note]'))).toContain('그림 하나를');
  });

  it('what could not be opened can be opened again', async () => {
    let tries = 0;
    const el = await mount({ load: async () => { if (tries++ === 0) throw new Error('no answer'); return documentOf(LIST[0]); } });
    await expect.poll(() => text($(el, '[role=alert]'))).toContain('no answer');
    expect($$(el, '.issues.wide .issue').length).toBe(9);
    $(el, '[role=alert] u-button')!.click();
    await drawn(el, '베어링');
  });

  it('waits without a word while the list is not there, and says so when it is empty', async () => {
    const el = await mount({ issues: undefined });
    expect($(el, '[role=status]')).toBeTruthy();
    el.issues = [];
    await el.updateComplete;
    expect(text($(el, '.none'))).toBe('No reports yet');
    el.issues = LIST;
    await drawn(el, '베어링');
  });

  it('numbers in the text are citations, and only web addresses become links', async () => {
    const el = await mount();
    await drawn(el, '베어링');
    expect([...$(el, 'u-marked-block')!.shadowRoot!.querySelectorAll('u-ref-tag')].length).toBe(3);
    expect($$(el, '.sources li').length).toBe(3);
    expect($$(el, '.sources a').map((a) => a.getAttribute('href'))).toEqual(['https://example.com/vibration']);
  });

  it('contents follow the reading, and stay on what was asked for even near the end', async () => {
    const el = await mount();
    const entries = () => $$(el, '.contents.wide button');
    await expect.poll(() => entries().map(text)).toEqual(['요약', '압축기 2호', '까닭', '할 일', '설비별 점검', '다음 주']);
    expect(entries().map((e) => e.className)).toEqual(['', '', 'sub', 'sub', '', '']);
    const now = () => text($(el, '.contents.wide [aria-current]'));
    expect(now()).toBe('요약');
    entries()[5].click();
    await expect.poll(now).toBe('다음 주');
    await expect.poll(() => $(el, '.page')!.scrollTop).toBeGreaterThan(0);
    await new Promise((done) => setTimeout(done, 700));
    expect(now()).toBe('다음 주');
    expect($(el, 'u-marked-block')!.shadowRoot!.activeElement?.textContent).toBe('다음 주');
    $(el, '.page')!.dispatchEvent(new WheelEvent('wheel'));
    $(el, '.page')!.scrollTo({ top: 0, behavior: 'instant' });
    await expect.poll(now).toBe('요약');
  });

  it('a link in the text goes to its heading, and the contents follow it', async () => {
    const base = document.createElement('base');
    base.href = '/another/place/';
    document.head.append(base);
    try {
      const el = await mount({ load: async () => documentOf(LIST[0], `${BODY}\n[to the summary](#요약)\n`) });
      await drawn(el, 'to the summary');
      await expect.poll(() => $$(el, '.contents.wide button').length).toBe(6);
      const now = () => text($(el, '.contents.wide [aria-current]'));
      $$(el, '.contents.wide button')[5].click();
      await expect.poll(now).toBe('다음 주');
      await expect.poll(() => $(el, '.page')!.scrollTop).toBeGreaterThan(0);
      [...$(el, 'u-marked-block')!.shadowRoot!.querySelectorAll('a')].at(-1)!.click();
      await expect.poll(now, { timeout: 4000 }).toBe('요약');
      expect($(el, 'u-marked-block')!.shadowRoot!.activeElement?.textContent).toBe('요약');
    } finally {
      base.remove();
    }
  });

  it('files without a header are issues too, named by what the app knows', async () => {
    const old = [{ issue: '20261213-0600', state: 'ready' as const }, { issue: '20261220-0600', state: 'ready' as const, made: '2026-12-20T06:00:00+09:00' }];
    const el = await mount({ issues: old, load: async (key) => `# Report ${key}\n\ntext of ${key}` });
    await drawn(el, 'text of 20261220-0600');
    expect(text($(el, 'h1'))).toBe('Report 20261220-0600');
    expect($$(el, '.issues.wide .issue').length).toBe(2);
    expect(text($$(el, '.issues.wide .issue')[1])).toBe('20261213-0600');
  });

  it('a short text has no contents', async () => {
    const el = await mount({ text: '# One\n\ntext\n\n## Two\n\nmore' });
    await drawn(el, 'more');
    expect($(el, '.contents')).toBeNull();
    expect($(el, '.issues')).toBeNull();
    expect(text($(el, 'h1'))).toBe('One');
  });

  it('shapes itself by its place, not by the window', async () => {
    const seen = (el: UReportViewer, css: string) => { const node = $(el, css); return !!node && node.getClientRects().length > 0; };
    const narrow = await mount({}, 390);
    await drawn(narrow, '베어링');
    expect([seen(narrow, '.issues.wide'), seen(narrow, '.bar'), seen(narrow, '.contents.wide'), seen(narrow, '.contents-button')]).toEqual([false, true, false, false]);
    expect($(narrow, '.page')!.scrollWidth).toBeLessThanOrEqual(390);
    const middle = await mount({}, 1000);
    await drawn(middle, '베어링');
    expect([seen(middle, '.issues.wide'), seen(middle, '.bar'), seen(middle, '.contents.wide'), seen(middle, '.contents-button')]).toEqual([true, false, false, true]);
  });

  it('in a narrow place issues and contents open in a sheet, and an asked heading is not under the bar', async () => {
    const el = await mount({}, 390);
    await drawn(el, '베어링');
    await userEvent.click($(el, '.bar .now')!);
    await expect.poll(() => $(el, 'u-drawer')!.hasAttribute('open')).toBe(true);
    $$(el, 'u-drawer .issue')[1].click();
    await expect.poll(() => el.issue).toBe(LIST[1].issue);
    await expect.poll(() => $(el, 'u-drawer')!.hasAttribute('open')).toBe(false);
    await expect.poll(() => $(el, '.to-contents')).toBeTruthy();
    $(el, '.to-contents')!.click();
    await expect.poll(() => $$(el, 'u-drawer .contents button').length).toBe(6);
    $$(el, 'u-drawer .contents button')[2].click();
    await new Promise((done) => setTimeout(done, 900));
    const heading = [...$(el, 'u-marked-block')!.shadowRoot!.querySelectorAll('h3')][0].getBoundingClientRect();
    expect(heading.top).toBeGreaterThanOrEqual($(el, '.bar')!.getBoundingClientRect().bottom);
    // back and forth
    $(el, '.bar u-icon-button[name=chevron-right]')!.click();
    await expect.poll(() => el.issue).toBe(LIST[0].issue);
  });

  it('prints the report and nothing around it, then leaves the page as it was', async () => {
    const outside = document.createElement('nav');
    outside.textContent = 'menu';
    document.body.append(outside);
    const el = await mount();
    await drawn(el, '베어링');
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    $(el, 'u-icon-button[name=print]')!.click();
    expect(print).toHaveBeenCalledOnce();
    const rules = document.adoptedStyleSheets.at(-1)!;
    const marked = document.querySelectorAll('[data-report-print-path]');
    expect([...marked].map((e) => e.localName)).toEqual(['html', 'body', 'div', 'u-report-viewer']);
    expect(rules.cssRules[0].cssText).toContain('print');
    window.dispatchEvent(new Event('afterprint'));
    expect(document.querySelector('[data-report-print-path]')).toBeNull();
    expect(document.adoptedStyleSheets).not.toContain(rules);
  });

  it('speaks the language of the page and follows it', async () => {
    const el = await mount();
    await drawn(el, '베어링');
    Locale.set('ko');
    await expect.poll(() => text($(el, '.issues.wide h2'))).toBe('회차');
    expect(text($(el, '.issues.wide .issue'))).toMatch(/12월 14일/);
    expect(text($(el, '.facts'))).toContain('에 만듦');
  });

  it('its words can be told from what they stand on, light and dark', async () => {
    const grey = (colour: string) => { const [r, g, b] = colour.match(/[\d.]+/g)!.map(Number); return (r * 299 + g * 587 + b * 114) / 1000; };
    for (const theme of ['light', 'dark']) {
      document.documentElement.setAttribute('theme', theme);
      const el = await mount();
      const chosen = getComputedStyle($(el, '.issues.wide [aria-current]')!);
      expect(Math.abs(grey(chosen.color) - grey(chosen.backgroundColor)), theme).toBeGreaterThan(90);
      const page = getComputedStyle(document.documentElement).getPropertyValue('--u-bg-color') && (() => { const i = document.createElement('i'); i.style.color = 'var(--u-bg-color)'; document.body.append(i); return getComputedStyle(i).color; })();
      for (const css of ['.issue small.failed', '.issue small.flawed']) expect(Math.abs(grey(getComputedStyle($(el, css)!).color) - grey(page)), `${theme} ${css}`).toBeGreaterThan(90);
    }
    document.documentElement.removeAttribute('theme');
  });

  it('years stand between the issues of more than one', async () => {
    const el = await mount({ issues: issues(60), load: async () => documentOf(LIST[0], BODY) });
    expect($$(el, '.issues.wide h3').map(text)).toEqual(['2026', '2025']);
  });
});
