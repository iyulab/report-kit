import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import '@iyulab/components/styles/tokens.css';
import { UReportViewer } from '../../src/viewer-figures.js';
import { findFences } from '../../src/fences.js';
import { documentOf } from '../samples.js';
import { FIGURES } from '../figure-samples.js';

it('draws in the viewer every figure the file holds', async () => {
  await page.viewport(1440, 900);
  const viewer = new UReportViewer();
  viewer.text = documentOf({ issue: '2026-12-20', state: 'ready' }, FIGURES);
  viewer.style.height = '800px';
  document.body.append(viewer);
  const blocks = () => [...viewer.shadowRoot!.querySelector('u-marked-block')?.shadowRoot?.querySelectorAll('u-element-block') ?? []]
    .map((block) => block.shadowRoot?.querySelector('u-widget-block, u-diagram-block, u-mermaid-block, u-scene-block')).filter((block) => !!block);
  await expect.poll(() => blocks().length, { timeout: 5000 }).toBe(findFences(FIGURES).length);
  const drawn = (block: Element) => !!block.shadowRoot?.querySelector('.viewport svg, u-widget') && !block.shadowRoot.querySelector('.refused');
  await expect.poll(() => blocks().map((block) => `${block.localName} ${drawn(block)}`), { timeout: 6000 }).toEqual(blocks().map((block) => `${block.localName} true`));
});
