/** The look of the viewer's page, on paper as well. One scheme: drawings are made for a light ground. */
export const STYLE = `
:root { color-scheme: light; --text: #1f2328; --weak: #59636e; --line: #d1d9e0; --ground: #f6f8fa; --link: #1565c0; --warn: #fff4ce; }
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body { margin: 0; background: #fff; color: var(--text); font: 16px/1.75 system-ui, -apple-system, "Segoe UI", "Noto Sans KR", "Malgun Gothic", sans-serif; word-break: keep-all; overflow-wrap: anywhere; }
a { color: var(--link); }
:target { scroll-margin-top: 16px; }
.page { display: grid; grid-template-columns: minmax(0, 720px); justify-content: center; padding: 36px 24px 96px; }
.page > * { min-width: 0; }
header { padding-bottom: 20px; border-bottom: 1px solid var(--line); }
header h1 { margin: 0; font-size: 28px; line-height: 38px; letter-spacing: -.01em; }
.facts { display: flex; flex-wrap: wrap; gap: 2px 16px; margin: 8px 0 0; font-size: 13px; line-height: 20px; color: var(--weak); font-variant-numeric: tabular-nums; }
.facts a { color: inherit; }
.note { margin-top: 20px; padding: 10px 14px; border-radius: 8px; background: var(--warn); font-size: 13px; line-height: 20px; }
.note ul, .instead ul { margin: 0; padding-inline-start: 18px; }
.instead h2 { margin: 28px 0 6px; font-size: 18px; line-height: 26px; }
.contents { margin-top: 20px; font-size: 14px; line-height: 20px; }
.contents h2 { margin: 0 0 6px; font-size: 13px; color: var(--weak); }
.contents ul { margin: 0; padding: 0; list-style: none; }
.contents a { display: block; padding: 4px 0 4px 12px; border-inline-start: 2px solid var(--line); color: var(--weak); text-decoration: none; }
.contents a:hover { color: var(--text); text-decoration: underline; }
.contents .sub a { padding-inline-start: 26px; }
.body { padding-top: 24px; }
.body > :first-child { margin-top: 0; }
.body h1, .body h2, .body h3, .body h4, .body h5, .body h6 { margin: 24px 0 16px; line-height: 1.4; break-after: avoid; }
.body h1 { font-size: 22px; } .body h2 { font-size: 20px; } .body h3, .body h4 { font-size: 16px; } .body h5, .body h6 { font-size: 14px; }
.body p, .body blockquote, .body pre, .body figure, .body .table { margin: 0 0 16px; }
.body ul, .body ol { margin: 0 0 16px; padding-inline-start: 2em; }
.body li + li { margin-top: .25em; }
.body li > ul, .body li > ol { margin-bottom: 0; }
.body blockquote { padding-inline-start: 1em; border-inline-start: 4px solid var(--line); color: var(--weak); }
.body hr { margin: 24px 0; border: 0; border-top: 1px solid var(--line); }
.body img { max-width: 100%; height: auto; }
.body code { padding: .15em .35em; border-radius: 4px; background: var(--ground); font: .875em/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.body pre { padding: 14px 16px; border-radius: 8px; background: var(--ground); overflow: auto; line-height: 20px; }
.body pre code { padding: 0; background: none; font-size: 13px; }
.body .table { overflow-x: auto; }
.body table { border-collapse: collapse; font-size: 14px; line-height: 20px; font-variant-numeric: tabular-nums; }
.body th, .body td { padding: 8px 12px; border: 1px solid var(--line); text-align: start; }
.body th { background: var(--ground); }
.body .right { text-align: end; } .body .center { text-align: center; }
.body figure { overflow-x: auto; break-inside: avoid; }
.body figure svg { display: block; min-width: calc(var(--width, 0px) * .8); max-width: 100%; height: auto; }
.body figure figure:last-child { margin-bottom: 0; }
.body figcaption { margin-bottom: 8px; font-size: 14px; font-weight: 600; line-height: 20px; }
.cite { font-size: 12px; line-height: 0; }
.cite a { padding: 0 1px; text-decoration: none; }
.sources { margin-top: 44px; padding-top: 20px; border-top: 1px solid var(--line); font-size: 14px; line-height: 24px; }
.sources h2 { margin: 0 0 8px; font-size: 15px; line-height: 22px; }
.sources ol { margin: 0; padding-inline-start: 22px; color: var(--weak); }
.sources small { display: block; font-size: 13px; line-height: 18px; }
@media (min-width: 1080px) {
  .listed { grid-template: auto 1fr / minmax(0, 720px) 200px; column-gap: 48px; }
  .listed .contents { grid-area: 1 / 2 / span 2; position: sticky; top: 36px; align-self: start; max-height: calc(100vh - 72px); margin: 0; overflow: auto; font-size: 13px; }
}
@media (max-width: 760px) { .page { padding: 20px 16px 72px; } header h1 { font-size: 23px; line-height: 32px; } }
@media print {
  .page { display: block; padding: 0; }
  .contents { display: none; }
  .body pre { white-space: pre-wrap; }
  .body .table, .body pre, .body figure { overflow: visible; }
  .body figure svg { min-width: 0; }
  tr, .sources li { break-inside: avoid; }
  thead { display: table-header-group; }
  .sources a[href]::after { content: " (" attr(href) ")"; font-size: 12px; }
}
`;
