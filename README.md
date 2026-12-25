# report-kit

A shared home for reports that are written on a schedule and read in an app: one document contract, a viewer, static output, and
the bookkeeping of when each issue is due.

**Status: early.** The document contract and the issues are written and tested. The viewer and the static output are not there yet, and
nothing is published.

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

## What it builds on

report-kit assembles; it does not draw.

- [`@iyulab/chat-components`](https://github.com/iyulab/node-chat-components) — markdown and the blocks inside it. A fence that draws
  in a chat answer draws the same way in a report.
- [`@iyulab/u-widgets`](https://github.com/iyulab/u-widgets) — charts and figures
- [`declart`](https://github.com/iyulab/declart) — diagrams
- [`@iyulab/u-scene`](https://github.com/iyulab/u-scene) — engineering scenes
- [`@iyulab/canopy`](https://github.com/iyulab/canopy) — static pages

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
