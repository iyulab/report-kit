import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';

import { UElement } from '@iyulab/components/base';
import '@iyulab/components/button';
import '@iyulab/components/drawer';
import '@iyulab/components/icon';
import '@iyulab/components/icon-button';
import '@iyulab/components/skeleton';
import '@iyulab/chat-components';
import type { MarkedHeading, UMarkedBlock } from '@iyulab/chat-components';

import { readReport, type Report } from '../document.js';
import { bodyFor } from './body.js';
import { issueYear, momentText, periodText } from './dates.js';
import './icons.js';
import { messages } from './messages.js';
import { printAlone } from './printAlone.js';
import { styles } from './UReportViewer.styles.js';

/** One line of the list. The fields are those of the document, as far as the app knows them before it is opened. */
export type ReportIssue = Pick<Report, 'state'> & Partial<Pick<Report, 'title' | 'period' | 'made'>> & {
  /** Key of the issue. In text order it is in time order. */
  issue: string;
};

export interface IssueChangeEventDetail {
  issue: string;
}

type Shown = { is: 'opening' } | { is: 'refused'; why: string } | { is: 'open'; report: Report; value: string; refs: ReturnType<typeof bodyFor>['refs'] };

/** Two contents entries tell nothing the page does not. */
const FEWEST_CONTENTS = 3;
const NARROW = 760;

/**
 * Reads reports: the list of issues, the chosen one with its sources, a table of contents, and print.
 *
 * Give it `issues` and `load` for a report that is written again and again, or `text` for a single document. It fills the place it stands
 * in, so give that place a height.
 *
 * @slot actions - Buttons of the app next to print, such as one that makes an issue now
 * @slot none - What stands there when there is no issue yet
 *
 * @csspart page - The part that scrolls: the report itself
 * @csspart body - The text of the report
 *
 * @event issue-change - The reader chose another issue. detail: `{ issue }`
 */
@customElement('u-report-viewer')
export class UReportViewer extends UElement {
  static styles = [super.styles, styles];

  /** Name of the report. Without it, the title of the document that is open. */
  @property() name?: string;
  /** The issues there are, in any order. `undefined` while the app does not know yet. */
  @property({ attribute: false }) issues?: readonly ReportIssue[];
  /** Key of the issue on screen. Without it, the newest. */
  @property({ reflect: true }) issue?: string;
  /** Gets the document of an issue. `signal` is aborted when the reader has gone on to another. */
  @property({ attribute: false }) load?: (issue: string, signal: AbortSignal) => Promise<string>;
  /** A single document, without a list. */
  @property({ attribute: false }) text?: string;

  @state() private shown: Shown = { is: 'opening' };
  @state() private headings: MarkedHeading[] = [];
  @state() private reading?: MarkedHeading;
  @state() private drawer?: 'issues' | 'contents';

  @query('.page') private readonly page?: HTMLElement | null;
  @query('u-marked-block') private readonly marked?: UMarkedBlock | null;

  /** Newest first. */
  private sorted: ReportIssue[] = [];
  /** What is open or being opened. */
  private opened?: string;
  private opening?: AbortController;
  /** The heading the reader asked for. It stays the current one even when the page is too short to bring it to the top. */
  private aimed?: MarkedHeading;

  disconnectedCallback(): void {
    this.opening?.abort();
    this.opening = undefined;
    if (this.shown.is === 'opening') this.opened = undefined;
    super.disconnectedCallback();
  }

  protected willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    if (changed.has('issues')) this.sorted = [...(this.issues ?? [])].sort((a, b) => (a.issue < b.issue ? 1 : a.issue > b.issue ? -1 : 0));
    if (this.text !== undefined) {
      if (changed.has('text')) this.show(this.text);
      return;
    }
    if (changed.has('load') && changed.get('load') === undefined) this.opened = undefined;
    const key = this.current?.issue;
    if (key !== undefined && this.load && key !== this.opened) void this.open(key);
  }

  private get current(): ReportIssue | undefined {
    return this.issue === undefined ? this.sorted[0] : this.sorted.find((one) => one.issue === this.issue) ?? { issue: this.issue, state: 'ready' };
  }

  private async open(key: string): Promise<void> {
    this.opened = key;
    this.opening?.abort();
    const { signal } = this.opening = new AbortController();
    this.shown = { is: 'opening' };
    this.headings = [];
    this.reading = this.aimed = undefined;
    try {
      const text = await this.load!(key, signal);
      if (!signal.aborted) this.show(text);
    } catch (error) {
      if (!signal.aborted) this.shown = { is: 'refused', why: error instanceof Error ? error.message : String(error) };
    }
    if (!signal.aborted) this.page?.scrollTo({ top: 0, behavior: 'instant' });
  }

  private show(text: string): void {
    const report = readReport(text);
    this.shown = { is: 'open', report, ...bodyFor(report.body, report.title, report.sources) };
  }

  render() {
    if (this.text === undefined && this.issues?.length === 0 && this.issue === undefined) {
      return html`<div class="none"><slot name="none"><h2>${messages.text('none')}</h2></slot></div>`;
    }
    const listed = this.text === undefined;
    const contents = this.contents();
    return html`
      <div class="viewer">
        <div class="grid ${listed ? '' : 'single'}">
          ${listed ? html`<nav class="issues wide" aria-label=${messages.text('issues')}><h2>${messages.text('issues')}</h2>${this.renderIssues()}</nav>` : nothing}
          <div class="page" part="page" tabindex="0" role="region" aria-label=${this.title_()}
            @scroll=${this.follow} @wheel=${this.release} @touchmove=${this.release} @keydown=${this.release}>
            <div class="columns ${contents.length ? '' : 'plain'}">
              <article aria-busy=${this.shown.is === 'opening' ? 'true' : nothing}>
                ${listed || contents.length ? this.renderBar(listed, contents.length > 0) : nothing}
                ${this.renderHead(contents.length > 0)}
                ${this.renderShown()}
              </article>
              ${contents.length ? html`<nav class="contents wide" aria-label=${messages.text('contents')}>
                <h2>${messages.text('contents')}</h2>${this.renderContents(contents)}
              </nav>` : nothing}
            </div>
          </div>
        </div>
      </div>
      <u-drawer closable placement=${this.clientWidth <= NARROW ? 'bottom' : 'right'} ?open=${this.drawer !== undefined} @hide=${this.closeDrawer}>
        <span slot="header">${messages.text(this.drawer ?? 'issues')}</span>
        ${this.drawer === 'issues' ? html`<nav class="issues">${this.renderIssues()}</nav>`
          : this.drawer === 'contents' ? html`<nav class="contents">${this.renderContents(contents)}</nav>` : nothing}
      </u-drawer>`;
  }

  private title_(): string {
    return this.name ?? (this.shown.is === 'open' ? this.shown.report.title : this.current?.title) ?? '';
  }

  private labelOf(one: Pick<ReportIssue, 'issue' | 'title' | 'period' | 'made'>, withYear = true): string {
    return one.period ? periodText(one.period, withYear) : one.made ? momentText(one.made, withYear) : one.title || one.issue;
  }

  private renderIssues(): TemplateResult {
    const years = new Map<number | undefined, ReportIssue[]>();
    for (const one of this.sorted) years.set(issueYear(one), [...(years.get(issueYear(one)) ?? []), one]);
    const grouped = years.size > 1;
    const now = this.current?.issue;
    return html`${[...years].map(([year, list]) => html`
      ${grouped && year !== undefined ? html`<h3>${messages.text('year', { year: String(year) })}</h3>` : nothing}
      <ul>${list.map((one) => {
        const mark = one.state === 'ready' ? undefined : one.state;
        return html`<li><button class="issue" type="button" aria-current=${one.issue === now ? 'true' : nothing} @click=${() => this.choose(one.issue)}>
          <span>${this.labelOf(one, !grouped)}</span>${mark ? html`<small class=${mark}>${messages.text(mark)}</small>` : nothing}
        </button></li>`;
      })}</ul>`)}`;
  }

  private renderBar(listed: boolean, contents: boolean): TemplateResult {
    const at = this.sorted.findIndex((one) => one.issue === this.current?.issue);
    const step = (to: ReportIssue | undefined, icon: string, name: 'older' | 'newer') => html`
      <u-icon-button lib="internal" name=${icon} aria-label=${messages.text(name)} ?disabled=${!to} @click=${() => to && this.choose(to.issue)}></u-icon-button>`;
    const label = this.current ? this.labelOf(this.current) : '';
    return html`<div class="bar">
      ${listed ? html`
        ${step(at < 0 ? undefined : this.sorted[at + 1], 'chevron-left', 'older')}
        <button class="now" type="button" aria-haspopup="dialog" aria-label=${messages.text('chooseIssue', { issue: label })} @click=${() => { this.drawer = 'issues'; }}>
          ${label}<u-icon lib="internal" name="chevron-down"></u-icon></button>
        ${step(this.sorted[at - 1], 'chevron-right', 'newer')}` : nothing}
      ${contents ? html`<button class="to-contents" type="button" aria-haspopup="dialog" @click=${() => { this.drawer = 'contents'; }}>${messages.text('contents')}</button>` : nothing}
    </div>`;
  }

  private renderHead(contents: boolean): TemplateResult {
    const report = this.shown.is === 'open' ? this.shown.report : undefined;
    const { period, made } = { ...this.current, ...(report?.period && { period: report.period }), ...(report?.made && { made: report.made }) };
    const readable = report !== undefined && report.state !== 'failed';
    const count = readable ? report.sources.length : 0;
    return html`<header>
      <div class="top">
        <h1>${this.title_()}</h1>
        <div class="actions">
          <slot name="actions"></slot>
          ${contents ? html`<u-icon-button class="contents-button" lib="internal-report" name="contents" aria-label=${messages.text('contents')} @click=${() => { this.drawer = 'contents'; }}></u-icon-button>` : nothing}
          <u-icon-button lib="internal-report" name="print" aria-label=${messages.text('print')} ?disabled=${!readable} @click=${() => printAlone(this)}></u-icon-button>
        </div>
      </div>
      <div class="facts">
        ${period ? html`<span>${periodText(period)}</span>` : nothing}
        ${made ? html`<span>${messages.text(report?.state === 'failed' ? 'tried' : 'made', { when: momentText(made) })}</span>` : nothing}
        ${count ? html`<button type="button" @click=${this.toSources}>${messages.text('sourceCount', { count: String(count) })}</button>` : nothing}
      </div>
    </header>`;
  }

  private renderShown(): TemplateResult {
    const { shown } = this;
    if (shown.is === 'opening') {
      return html`<div class="waiting" role="status"><span class="unseen">${messages.text('opening')}</span>
        ${['40%', '100%', '96%', '60%'].map((width) => html`<u-skeleton effect="shimmer" width=${width} height="16px"></u-skeleton>`)}
        <u-skeleton effect="shimmer" width="100%" height="200px"></u-skeleton></div>`;
    }
    if (shown.is === 'refused') {
      return html`<div class="instead" role="alert"><h2>${messages.text('notOpened')}</h2><p>${shown.why}</p>
        <u-button appearance="outlined" @click=${() => this.current && void this.open(this.current.issue)}>${messages.text('openAgain')}</u-button></div>`;
    }
    const { report, value, refs } = shown;
    const problems = report.problems.length ? html`<ul>${report.problems.map(({ text }) => html`<li>${text}</li>`)}</ul>` : nothing;
    if (report.state === 'failed') {
      const at = this.sorted.findIndex((one) => one.issue === this.current?.issue);
      const before = at < 0 ? undefined : this.sorted.slice(at + 1).find((one) => one.state !== 'failed');
      return html`<div class="instead"><h2>${messages.text('failedTitle')}</h2>${problems}
        ${before ? html`<u-button appearance="outlined" @click=${() => this.choose(before.issue)}>${messages.text('seeOlder', { issue: this.labelOf(before) })}</u-button>` : nothing}</div>`;
    }
    return html`
      ${report.state === 'flawed' ? html`<div class="note" role="note"><b class="flawed">${messages.text('flawedNote')}</b>${problems}</div>` : nothing}
      <u-marked-block part="body" .value=${value} .refs=${refs} .tableToolbarMinRows=${20} @headings-change=${this.readHeadings}
        @link-activate=${this.release}></u-marked-block>
      ${report.sources.length ? html`<section class="sources"><h2 tabindex="-1">${messages.text('sources')}</h2>
        <ol>${report.sources.map(({ title, url, note }) => {
          const href = safeUrl(url);
          return html`<li>${href ? html`<a href=${href} target="_blank" rel="noopener noreferrer">${title}</a>` : title}${note ? html`<small>${note}</small>` : nothing}</li>`;
        })}</ol></section>` : nothing}`;
  }

  /** The two highest levels the text uses. */
  private contents(): MarkedHeading[] {
    if (this.shown.is !== 'open' || this.shown.report.state === 'failed') return [];
    const top = Math.min(...this.headings.map(({ level }) => level));
    const entries = this.headings.filter(({ level, text }) => level <= top + 1 && text !== '');
    return entries.length < FEWEST_CONTENTS ? [] : entries;
  }

  private renderContents(entries: MarkedHeading[]): TemplateResult {
    const top = Math.min(...entries.map(({ level }) => level));
    const reading = this.reading?.element ?? entries[0]?.element;
    return html`<ul>${entries.map((entry) => html`<li><button type="button" class=${entry.level > top ? 'sub' : ''}
      aria-current=${entry.element === reading ? 'location' : nothing} @click=${() => this.goTo(entry)}>${entry.text}</button></li>`)}</ul>`;
  }

  private readHeadings(): void {
    this.headings = this.marked?.headings ?? [];
    this.follow();
  }

  /** Marks the section that is being read: the last one whose heading has passed the top. */
  private follow(): void {
    if (this.aimed) { this.reading = this.aimed; return; }
    const top = this.page?.getBoundingClientRect().top ?? 0;
    this.reading = this.contents().filter(({ element }) => element.getBoundingClientRect().top - top < 120).at(-1);
  }

  /** The reader moves the page by hand again. */
  private release(): void {
    this.aimed = undefined;
  }

  private goTo(entry: MarkedHeading): void {
    this.closeDrawer();
    this.reading = this.aimed = entry;
    this.reach(entry.element);
  }

  private toSources(): void {
    const sources = this.renderRoot.querySelector<HTMLElement>('.sources h2');
    if (sources) this.reach(sources);
  }

  /** Focus goes along, so that the next Tab or line of a screen reader starts there. */
  private reach(element: HTMLElement): void {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollIntoView({ block: 'start', behavior: calm ? 'instant' : 'smooth' });
    element.tabIndex = -1;
    element.style.outline = 'none';
    element.focus({ preventScroll: true });
  }

  private choose(issue: string): void {
    this.closeDrawer();
    if (issue === this.current?.issue) return;
    this.issue = issue;
    this.fire<IssueChangeEventDetail>('issue-change', { detail: { issue }, cancelable: false });
  }

  private closeDrawer(): void {
    this.drawer = undefined;
  }
}

/** Sources can come from outside: only addresses that open a page are links. */
function safeUrl(url: string | undefined): string | undefined {
  return url !== undefined && /^https?:\/\//i.test(url) ? url : undefined;
}

declare global {
  interface HTMLElementTagNameMap {
    'u-report-viewer': UReportViewer;
  }
  interface HTMLElementEventMap {
    'issue-change': CustomEvent<IssueChangeEventDetail>;
  }
}
