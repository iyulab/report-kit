# Changelog

## [Unreleased]

### Added

- **`/static` — `renderReport()`**: the same report as one HTML file with no script and nothing to fetch, for a mail, an archive or paper. It
  reads a text by the viewer's rules, takes the engines that draw fences from you, and needs no browser. Needs `marked`, and `katex` when
  there are formulas; both stay optional for apps that do not use it.
- **`/viewer` — `<u-report-viewer>`**: reads reports in an app. A list of issues, the text with its diagrams, tables and citations, a table
  of contents, the sources, print. Needs `@iyulab/chat-components`, `@iyulab/components` and `lit`, which stay optional for apps that only read
  and check documents.
- **The document contract** — `readReport` and `writeReport` for markdown with a header; `cleanBody`, `checkReport` and
  `demoteBlocks` for what a model wrote. No dependencies.
- `made` is read only when it is an ISO 8601 date or time; other text is reported in `unread`.

### Fixed

- `/viewer`: an emoji made of several (a family, a profession) came apart into its pieces.
