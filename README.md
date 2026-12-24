# report-kit

A shared home for reports that are written on a schedule and read in an app: one document contract, a viewer, static output, and
the bookkeeping of when each issue is due.

**Status: design.** Nothing is published yet. This page states what the kit is for and where it stops; the API is not decided.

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
