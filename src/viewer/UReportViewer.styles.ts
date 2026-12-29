import { css } from 'lit';

export const styles = css`
  :host {
    display: block;
    height: 100%;
    color: var(--u-txt-color, CanvasText);
    font-family: var(--u-font-base, system-ui, sans-serif);
    font-size: 14px;
    line-height: 22px;
    word-break: keep-all;
    overflow-wrap: anywhere;
  }
  :host([hidden]) { display: none; }
  h1, h2, h3, p, ul, ol { margin: 0; padding: 0; }
  ul { list-style: none; }

  /* The place the viewer stands in decides its shape, not the window: an app may have a menu beside it. */
  .viewer { container-type: inline-size; height: 100%; }
  .grid { display: grid; grid-template-columns: 232px minmax(0, 1fr); height: 100%; }
  .grid.single { grid-template-columns: minmax(0, 1fr); }

  .issues, .contents { overflow: auto; }
  .issues.wide { padding: 20px 10px 40px; border-inline-end: 1px solid var(--u-border-color, #E0E0E0); }
  .issues h2, .contents h2 { font-size: 13px; font-weight: 600; line-height: 20px; color: var(--u-txt-color-weak, inherit); }
  .issues h2 { padding: 0 10px 8px; }
  .issues h3 { padding: 14px 10px 4px; font-size: 12px; font-weight: 600; line-height: 16px; color: var(--u-txt-color-weak, inherit); }
  button { border: 0; background: none; color: inherit; font: inherit; text-align: start; cursor: pointer; }
  button:focus-visible, .page:focus-visible, a:focus-visible { outline: 2px solid var(--u-primary-color, #1976D2); outline-offset: -2px; border-radius: 6px; }
  .issue {
    display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; width: 100%; min-height: 36px;
    padding: 6px 10px; border-radius: 8px; font-variant-numeric: tabular-nums;
  }
  .issue:hover { background: var(--u-bg-color-hover, #F5F5F5); }
  .issue[aria-current] { background: var(--u-primary-bg-color, #E3F2FD); color: var(--u-primary-color-strong, #1565C0); font-weight: 600; }
  .issue small { font-size: 12px; font-weight: 500; line-height: 16px; }
  .failed { color: var(--u-danger-color-strong, #C62828); }
  .flawed { color: var(--u-warning-color-strong, #8A4A00); }

  .page { min-width: 0; overflow: auto; }
  .columns { display: grid; grid-template-columns: minmax(0, 720px) 200px; justify-content: center; gap: 48px; padding: 36px 32px 96px; }
  .columns.plain { grid-template-columns: minmax(0, 720px); }
  article { min-width: 0; }

  .top { display: flex; align-items: start; gap: 16px; }
  h1 { flex: 1; min-width: 0; font-size: 28px; font-weight: 700; line-height: 38px; letter-spacing: -.01em; }
  .actions { display: flex; align-items: center; gap: 6px; }
  .facts {
    display: flex; flex-wrap: wrap; gap: 2px 16px; margin-top: 8px; padding-bottom: 20px; border-bottom: 1px solid var(--u-border-color, #E0E0E0);
    font-size: 13px; line-height: 20px; color: var(--u-txt-color-weak, inherit); font-variant-numeric: tabular-nums;
  }
  .facts button { padding: 0; text-decoration: underline; text-underline-offset: 2px; }
  .bar, .contents-button { display: none; }
  .note { margin-top: 20px; padding: 10px 14px; border-radius: 8px; background: var(--u-warning-bg-color, #FFF59D); font-size: 13px; line-height: 20px; }
  .note ul { list-style: disc; padding-inline-start: 18px; }

  u-marked-block {
    display: block; padding-top: 24px; font-size: 16px; line-height: 1.75;
    --marked-block-h1-font-size: 22px; --marked-block-h2-font-size: 20px; --marked-block-h3-font-size: 16px; --marked-block-heading-border: none;
  }
  .sources { margin-top: 44px; padding-top: 20px; border-top: 1px solid var(--u-border-color, #E0E0E0); }
  .sources h2 { margin-bottom: 8px; font-size: 15px; font-weight: 600; line-height: 22px; }
  .sources ol { padding-inline-start: 22px; line-height: 24px; color: var(--u-txt-color-weak, inherit); }
  .sources li { padding: 2px 0; }
  .sources a { color: var(--u-link-txt-color, #1565C0); }
  .sources small { display: block; font-size: 13px; line-height: 18px; }

  .contents.wide { position: sticky; top: 36px; align-self: start; max-height: calc(100vh - 72px); font-size: 13px; line-height: 20px; }
  .contents h2 { margin-bottom: 6px; }
  .contents button { display: block; width: 100%; padding: 4px 0 4px 12px; border-inline-start: 2px solid var(--u-border-color, #E0E0E0); color: var(--u-txt-color-weak, inherit); }
  .contents button:hover { color: var(--u-txt-color, inherit); }
  .contents button.sub { padding-inline-start: 26px; }
  .contents button[aria-current] { border-color: var(--u-primary-color, #1976D2); color: var(--u-primary-color-strong, #1565C0); font-weight: 600; }

  .instead { max-width: 460px; padding: 28px 0; }
  .instead h2 { margin-bottom: 6px; font-size: 18px; font-weight: 600; line-height: 26px; }
  .instead ul { margin-top: 8px; padding-inline-start: 20px; list-style: disc; }
  .instead p { color: var(--u-txt-color-weak, inherit); }
  .instead u-button { margin-top: 20px; }
  .none { display: grid; place-content: center; height: 100%; padding: 32px; text-align: center; }
  .none h2 { font-size: 18px; font-weight: 600; line-height: 26px; }
  .waiting { display: grid; gap: 12px; padding-top: 28px; }
  .unseen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

  @container (max-width: 1080px) {
    .columns { grid-template-columns: minmax(0, 720px); }
    .contents.wide { display: none; }
    .contents-button { display: inline-flex; }
  }
  @container (max-width: 760px) {
    .grid { grid-template-columns: minmax(0, 1fr); }
    .issues.wide { display: none; }
    .columns { padding: 0 16px 72px; }
    .top { padding-top: 16px; }
    h1 { font-size: 23px; line-height: 32px; }
    .page { scroll-padding-top: 60px; }
    .bar {
      display: flex; position: sticky; top: 0; z-index: 5; align-items: center; gap: 4px; min-height: 48px; margin: 0 -16px; padding: 2px 12px;
      background: var(--u-bg-color, Canvas); border-bottom: 1px solid var(--u-border-color, #E0E0E0);
    }
    .bar + header .contents-button { display: none; }
    .bar .now { display: flex; align-items: center; gap: 4px; min-width: 0; min-height: 44px; padding: 0 8px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .bar .to-contents { min-height: 44px; margin-inline-start: auto; padding: 0 8px; font-weight: 600; color: var(--u-txt-color-weak, inherit); }
    .bar u-icon-button { min-width: 44px; min-height: 44px; }
  }

  u-drawer { --drawer-size: 72vh; }
  u-drawer[placement='right'] { --drawer-size: 22rem; }
  u-drawer .issue, u-drawer .contents button { min-height: 44px; }

  @media print {
    :host, .viewer, .page { height: auto; overflow: visible; }
    .viewer { container-type: normal; }
    .grid, .columns { display: block; padding: 0; }
    .issues, .contents, .bar, .actions, u-drawer { display: none; }
    .sources li { break-inside: avoid; }
    .sources a[href]::after { content: ' (' attr(href) ')'; font-size: 12px; }
  }
`;
