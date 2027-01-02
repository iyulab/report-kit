import { buildScene, readScene, readWidgetSpec } from '@iyulab/chat-components/fences';
import type { Drawing } from '../static.js';
import { valuesOf } from './values.js';

/** Draws at once, or throws the reason. */
type Draw = (body: string) => Drawing;

/** The column of text in the static file. */
const WIDTH = 720;

async function load<T>(packages: string, from: () => Promise<T>): Promise<T> {
  try {
    return await from();
  } catch (cause) {
    throw new Error(`[@iyulab/report-kit] could not load ${packages} — install it, or leave its figure out of loadFigures()`, { cause });
  }
}

function json(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    throw new Error('not JSON');
  }
}

/**
 * The viewer takes a drawing apart before it shows it; a file has no parser to do that with. The engines escape what they are given, and
 * nothing that could run or fetch belongs in what they draw — a drawing that holds any is not used.
 */
function still(svg: string): string {
  for (const [mark] of svg.matchAll(/<[a-zA-Z](?:"[^"]*"|'[^']*'|[^"'>])*>/g)) {
    if (/^<(?:script|foreignObject|iframe|object|embed|image|a|use|animate\w*|set)[\s/>]/i.test(mark) || /\son\w+\s*=/i.test(mark.replace(/"[^"]*"|'[^']*'/g, '""'))
      || /(?:url\(\s*["']?|href=["']?)(?!["']?#)[^\s)"']/i.test(mark)) throw new Error('the drawing holds more than a drawing');
  }
  return svg;
}

/** A gantt writes the date of every line, also where they run into each other: keeps those that can be read, and every line. */
function thinTicks(svg: string): string {
  let end = -Infinity;
  return svg.replace(/(<g class="tick"[^>]*>[^]*?)(<text x="([\d.-]+)"[^>]*?(?: font-size="([\d.]+)")?[^>]*>([^<]*)<\/text>)/g, (whole, line: string, _label, x: string, size: string | undefined, words: string) => {
    const half = (words.length * Number(size ?? 10) * 0.6) / 2;
    if (Number(x) - half < end + 6) return line;
    end = Number(x) + half;
    return whole;
  });
}

export async function loadMermaid(): Promise<Draw> {
  const mermaid = (await load('mermaid', () => import('mermaid'))).createMermaid();
  // The model wrote the text: no links, no pictures, and no setting in the text changes that.
  mermaid.initialize({ securityLevel: 'stricter' });
  const types = mermaid.getRegisteredDiagramsMetadata().map(({ id }) => id).filter((id) => /^\w/.test(id) && id !== 'error');
  // One by one: a kind that cannot be loaded takes only itself away.
  await Promise.allSettled(types.map((type) => mermaid.preload({ types: [type] })));
  return (body) => {
    const { svg: drawn, diagramType } = mermaid.renderSync(body, { id: 'drawing', config: { theme: 'default' }, availableWidth: WIDTH });
    const svg = diagramType === 'gantt' ? thinTicks(drawn) : drawn;
    if (/^<svg[^>]*\saria-labelledby=/.test(svg)) return still(svg);
    // A picture is one thing to a screen reader: without a name of its own, its words are the name.
    const words = [...svg.matchAll(/<text[\s>][^]*?<\/text>/g)].map(([text]) => text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).join(', ');
    const name = `${diagramType}: ${words.length > 300 ? `${words.slice(0, 300).replace(/&[^;]*$/, '')}…` : words}`.replace(/"/g, '&quot;');
    return still(svg.replace(/^<svg/, () => `<svg aria-label="${name}"`));
  };
}

export async function loadDeclart(): Promise<Draw> {
  const { renderJson } = await load('@iyulab/declart-web', () => import('@iyulab/declart-web'));
  const draw = (source: object) => still(renderJson(JSON.stringify(source), 'default', undefined, { transparent: true }));
  return (body) => {
    const source = json(body) as Record<string, unknown>;
    try {
      return draw(source);
    } catch (error) {
      // `view` only says how the same content is shown. The viewer draws the usual one when it is wrong, and so does the file.
      if (source?.view === undefined) throw error;
      const { view: _view, ...rest } = source;
      try {
        return draw(rest);
      } catch {
        throw error;
      }
    }
  };
}

export async function loadScene(): Promise<Draw> {
  const [core, engineering] = await load('@iyulab/u-scene', () => Promise.all([import('@iyulab/u-scene'), import('@iyulab/u-scene/engineering')]));
  return (body) => {
    const read = readScene(json(body));
    if ('refused' in read) throw new Error(read.refused);
    const scene = buildScene(engineering, read.preset, read.model);
    if (!scene) throw new Error('there is nothing to draw, or too much to tell apart');
    return still(core.renderToSvgString(scene));
  };
}

export async function loadWidget(locale: string): Promise<Draw> {
  const [core, { renderToSvgString }] = await load('@iyulab/u-widgets and echarts', () =>
    Promise.all([import('@iyulab/u-widgets'), import('@iyulab/u-widgets/static'), import('@iyulab/u-widgets/locales/ko')]));
  return (body) => {
    const read = readWidgetSpec(json(body));
    if ('refused' in read) throw new Error(read.refused);
    const { valid, errors } = core.validate(read.spec as Parameters<typeof core.validate>[0]);
    if (!valid) throw new Error(errors.join(' · '));
    return valuesOf(read.spec, core, locale, (chart) => still(renderToSvgString(chart as unknown as Parameters<typeof renderToSvgString>[0], { width: WIDTH, locale })));
  };
}
