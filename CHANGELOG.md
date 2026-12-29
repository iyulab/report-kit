# Changelog

## [Unreleased]

### Added

- **`/viewer` — `<u-report-viewer>`**: reads reports in an app. A list of issues, the text with its diagrams, tables and citations, a table
  of contents, the sources, print. Needs `@iyulab/chat-components`, `@iyulab/components` and `lit`, which stay optional for apps that only read
  and check documents.
- **The document contract** — `readReport` and `writeReport` for markdown with a header; `cleanBody`, `checkReport` and
  `demoteBlocks` for what a model wrote. No dependencies.
- `made` is read only when it is an ISO 8601 date or time; other text is reported in `unread`.
