/** Where each element on the way from the page down to the printed one stands, for the length of one print. */
const PATH = 'data-report-print-path';
const RULES = `@media print {
  :not([${PATH}]):has(~ [${PATH}]), [${PATH}] ~ :not([${PATH}]) { display: none !important; }
  [${PATH}] {
    display: block !important; position: static !important; width: auto !important; height: auto !important; min-height: 0 !important;
    max-width: none !important; max-height: none !important; margin: 0 !important; padding: 0 !important; overflow: visible !important;
    transform: none !important; contain: none !important; container-type: normal !important;
  }
}`;

/**
 * Prints one element and nothing around it. An app keeps a report inside a page as tall as the window; printed as it is, the paper would
 * show the menus and only the part of the text that was in view.
 */
export function printAlone(element: HTMLElement): void {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(RULES);
  const path: Element[] = [];
  const roots = new Set<Document | ShadowRoot>();
  let node: Node | null = element;
  while (node) {
    if (node instanceof Element) path.push(node);
    if (node instanceof ShadowRoot || node instanceof Document) roots.add(node);
    node = node instanceof Element ? node.assignedSlot ?? node.parentNode : node instanceof ShadowRoot ? node.host : null;
  }
  for (const part of path) part.setAttribute(PATH, '');
  for (const root of roots) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  addEventListener('afterprint', () => {
    for (const part of path) part.removeAttribute(PATH);
    for (const root of roots) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((s) => s !== sheet);
  }, { once: true });
  print();
}
