# report-kit

A shared home for reports that are written on a schedule and read in an app: one document contract, a viewer, static output, and
the bookkeeping of when each issue is due.

**Status: early.** The document contract, the viewer, the static output and the issues are written and tested. The .NET library is on
NuGet as a prerelease, [`Iyulab.ReportKit`](https://www.nuget.org/packages/Iyulab.ReportKit); the npm package is not published yet.

## What it is for

A report here is a markdown document that something — often a language model — writes again and again: every morning, every week,
every month. Apps that show such reports tend to build the same four parts. report-kit is meant to hold them once.

| Part | What it does |
|---|---|
| Document contract | Markdown with front matter: title, the period covered, which issue it is, its sources, its state. Checks that catch an empty body, a cut-off fence, or a block that cannot be drawn |
| Viewer | Web components to read a report: pick an issue, table of contents, sources, print |
| Static output | The same report as one HTML file that needs no script |
| Issues (.NET) | Which issues are due, catching up on missed ones, recording the ones that could not be made; one failure does not hold back the rest |

The parts can be used separately. An app that only needs static output does not take the viewer.

## The document

A report is markdown with a header of one field per line. A value is plain text, or JSON on one line. Any YAML reader reads it.

```markdown
---
title: Weekly equipment check
issue: 2026-W51
period: { "from": "2026-12-14", "to": "2026-12-20" }
made: 2026-12-21T06:00:12+09:00
state: ready
sources: [ { "title": "Inspection records", "url": "https://example.com/records" } ]
---
# Summary
…
```

| Field | Meaning |
|---|---|
| `title` | Without it, the first heading, then `issue` |
| `issue` | Key of the issue: unique within one report, and in text order it is in time order |
| `period` | What it covers. Dates include both ends |
| `made` | When it was made, ISO 8601 with an offset. A date alone is read too |
| `state` | `ready`; `flawed`: can be read, but something in it could not be drawn; `failed`: could not be made |
| `problems` | Why it is `flawed` or `failed`: `{ code, text }` |
| `sources` | `{ title, url?, note? }`. A `url` is untrusted: check its scheme before making it a link |

In the body, `[1]` names the first source: a viewer shows it as a citation. A number no source has, a link, and code stay as written.

Every field may be missing, so markdown without a header is a report too. An app may add fields of its own.

```ts
import { checkReport, cleanBody, demoteBlocks, jsonFence, readReport, writeReport } from '@iyulab/report-kit';

const fences = { chart: jsonFence((spec) => (isChart(spec) ? undefined : 'not a chart')) };   // what your viewer draws

const body = cleanBody(answer);                       // the text of a model, without its reasoning
const problems = checkReport(body, { fences });
if (problems.some((p) => p.remake)) throw new Error('ask again');   // empty, or cut off

const text = writeReport({
  title: 'Weekly equipment check',
  issue: '2026-W51',
  state: problems.length ? 'flawed' : 'ready',
  problems,
  body: demoteBlocks(body, fences),                   // a block that cannot be drawn is shown as code
});

const report = readReport(text);                      // report.unread: header lines that were not understood
```

`writeReport` writes the header, always first. A body that begins with a header of its own stays body, so a model cannot set the state
or the sources. An issue that could not be made is a document as well: `writeReport({ issue, state: 'failed', problems, body: '' })`.

| `code` | Found when | Make it again? |
|---|---|---|
| `empty` | The body is shorter than `minLength` (default 50 characters) | yes |
| `open-fence` | It stops inside a code fence | yes |
| `open-reasoning` | It stops inside a `<think>` | yes |
| `bad-block` | A fence named in `fences` cannot be drawn | no |

[`contract/cases.json`](contract/cases.json) holds the behaviour as data. The npm package and the .NET library both pass it.

## Issues (.NET)

A server that writes the reports keeps their issues with `Iyulab.ReportKit`: see [`dotnet/`](dotnet/README.md).

## The viewer

```bash
npm install @iyulab/report-kit @iyulab/chat-components @iyulab/components lit
```

```ts
import '@iyulab/components/styles/tokens.css';
import '@iyulab/report-kit/viewer';

const viewer = document.querySelector('u-report-viewer');
viewer.name = 'Weekly equipment check';
viewer.issues = await (await fetch('/reports/weekly')).json();   // [{ issue, period?, made?, state }]
viewer.load = async (issue, signal) => {
  const answer = await fetch(`/reports/weekly/${issue}`, { signal });
  if (!answer.ok) throw new Error('The server did not answer.');   // shown to the reader, with a button to try again
  return answer.text();
};
```

`<u-report-viewer>` lists the issues, newest first, and reads the chosen one: the text with its diagrams and tables, a table of contents,
the sources, print. An issue that could not be made stays in the list, says why, and leads to the last readable one. It shapes itself by the
place it stands in, not by the window — give that place a height.

| Property | |
|---|---|
| `issues` | The list, in any order. `undefined` while you do not know yet; `[]` says there are none |
| `load` | `(issue, signal) => Promise<string>`: the document of one issue. `signal` is aborted when the reader has gone on |
| `issue` | Key of the issue on screen (attribute, reflected). Without it, the newest |
| `text` | A single document instead of a list |
| `name` | Name of the report. Without it, the title of the open document |

| Event · slot | |
|---|---|
| `issue-change` | The reader chose another issue: `detail.issue` |
| slot `actions` | Your buttons next to print |
| slot `none` | What stands there when there is no issue yet |

Files from before there was a header open as they are. Give the name of the file as `issue` (`20261220-0600` sorts by time) and `made` as well,
to have a date in the list instead of that name.

`/viewer` draws `mermaid`. Import `@iyulab/report-kit/viewer/figures` instead to draw [every figure](#figures). Print puts only the report on paper, whatever stands around it. Words come in English and Korean; add a language with
`messages.register(locale, table)`.

## Figures

```bash
npm install @iyulab/u-widgets echarts @iyulab/declart-web mermaid @iyulab/u-scene       # or some of them
```

| To show | Fence | Drawn by |
|---|---|---|
| Numbers: a course over time, categories, the few figures a report opens with, states | `u-widget` | [`@iyulab/u-widgets`](https://github.com/iyulab/u-widgets) |
| A process, a structure, causes, periods, a comparison | `declart` | [`declart`](https://github.com/iyulab/declart) |
| Steps that branch and join, messages between parties, tasks with dates, records and their relations | `mermaid` | [`mermaid`](https://mermaid.js.org) |
| A shape or a position with its dimensions, to scale | `u-scene` | [`@iyulab/u-scene`](https://github.com/iyulab/u-scene) |
| Exact values to look up | a Markdown table | |

The model that writes, the check, and the file have to agree on what can be drawn. `loadFigures()` gives all three from one place:

```ts
import { checkReport, cleanBody, demoteBlocks } from '@iyulab/report-kit';
import { loadFigures } from '@iyulab/report-kit/figures';
import { renderReport } from '@iyulab/report-kit/static';

const { prompt, fences, draw } = await loadFigures();      // or loadFigures(['u-widget', 'mermaid'], { locale: 'ko' })

const answer = await askModel(`${yourInstructions}\n\n${prompt}`);     // which figure suits what, and how each is written
let body = cleanBody(answer);
const problems = checkReport(body, { fences });            // a fence passes when it can really be drawn
body = demoteBlocks(body, fences);                         // the others stay readable, as code
const html = await renderReport({ ...report, body }, { draw });
```

- The engines are loaded once, so keep the result. None of them needs a browser; `declart` and `u-scene` need Node 24 or newer.
- What a model may declare is what a chat answer may: data and labels. Buttons, forms, links, pictures and raw engine options are not drawn.
- In the static file, a widget that is not a chart stands as a table of its values: metrics, gauges, states, steps.

## The static file

```bash
npm install @iyulab/report-kit marked        # and katex, when your reports have formulas
```

```ts
import { writeFile } from 'node:fs/promises';
import { loadFigures } from '@iyulab/report-kit/figures';
import { renderReport } from '@iyulab/report-kit/static';

const { draw } = await loadFigures(undefined, { locale: 'ko' });
const html = await renderReport(text, {       // the document, or what readReport gave
  locale: 'ko',
  draw,                                       // add your own: { ...draw, plan: (body) => svg }
  onUndrawn: (fence, reason) => console.warn(fence, reason),
});
await writeFile('2026-W51.html', html);
```

One file, with the same content as in the viewer: title, period, contents, text, citations, sources; or why an issue could not be made. It
runs no script and asks no server for anything, and the same document always gives the same file. It prints as the viewer does.

| Option | |
|---|---|
| `draw` | What draws a fence, by its name: `(body) => svg`, or `{ svg, caption }`, or `{ table: { head?, rows }, caption }` for values without a picture; a promise is fine. The SVG goes in as it is, so use an engine that escapes what it draws |
| `onUndrawn` | Told `(fence, reason)` when `draw` threw or gave nothing. The reader gets the text of the fence as code |
| `locale` | Language of the words around the text and of dates. `en` (default) and `ko` are there |
| `words` | Words for another language, or instead of ours |
| `image` | `(src) => address`: where an image is shown from, usually a `data:` address. Without it, an image that is not in the text itself is a link |

- A fence without an entry in `draw` is shown as code.
- On a phone, a wide drawing shrinks as far as its words can be read and scrolls sideways from there.
- Times stand as in the document, with their offset: a file cannot know where its reader is.
- The page is light only, since drawings are made for one ground.

## What it builds on

report-kit assembles; it does not draw.

- [`@iyulab/chat-components`](https://github.com/iyulab/node-chat-components) — markdown and the blocks inside it. A fence that draws
  in a chat answer draws the same way in a report. The static file reads text by its rules too; they are built in, so a server that only
  writes files does not install it.
- [`@iyulab/u-widgets`](https://github.com/iyulab/u-widgets) — charts and figures
- [`declart`](https://github.com/iyulab/declart) and [`mermaid`](https://mermaid.js.org) — diagrams
- [`@iyulab/u-scene`](https://github.com/iyulab/u-scene) — engineering scenes

When one of these falls short, the fix belongs there, not in a copy here.

## What it leaves to the app

- Writing the text: model calls, prompts, reading the data
- Who may read a report
- Sending it: mail, messengers
- What the report means

## Principles

- **One document, two outputs.** The viewer and the static file show the same content.
- **Text from a model is untrusted input.** Only registered blocks are drawn, with only the properties they declare.
- **A missing issue is visible.** An issue that could not be made is recorded as such, never skipped in silence.
- **Open to restyling.** Design tokens first, then slots, then CSS parts.

## License

MIT
