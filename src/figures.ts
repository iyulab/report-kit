import type { FenceCheck } from './check.js';
import type { Drawing, DrawFence } from './static.js';
import { GUIDE, describeFence } from './figures/guide.js';
import { loadDeclart, loadMermaid, loadScene, loadWidget } from './figures/engines.js';

export type { Drawing, DrawFence, FenceCheck };

/** The fences a report can hold a drawing in, in the order the guide names them. */
const LOADERS = { 'u-widget': loadWidget, declart: loadDeclart, mermaid: loadMermaid, 'u-scene': loadScene } as const;
export type FigureName = keyof typeof LOADERS;

export interface FigureOptions {
  /** Language of the numbers and of the words a figure adds itself. Default `en`. */
  locale?: string;
}

/** One set for the three who have to agree: the model that writes, the check before a report is kept, and the file that is made of it. */
export interface Figures {
  /** What to tell the model: which figure suits what, and how each is written. */
  prompt: string;
  /** For `checkReport` and `demoteBlocks`: a fence passes when it can really be drawn. */
  fences: Record<string, FenceCheck>;
  /** For `renderReport`. */
  draw: Record<string, DrawFence>;
}

/**
 * Loads the engines that draw in a report. Name the ones you installed; without names, all four.
 *
 * @throws When an engine is not installed.
 */
export async function loadFigures(names: readonly FigureName[] = Object.keys(LOADERS) as FigureName[], { locale = 'en' }: FigureOptions = {}): Promise<Figures> {
  const chosen = (Object.keys(LOADERS) as FigureName[]).filter((name) => names.includes(name));
  const unknown = names.find((name) => !Object.hasOwn(LOADERS, name));
  if (unknown !== undefined) throw new Error(`[@iyulab/report-kit] there is no figure "${unknown}" — ${Object.keys(LOADERS).join(', ')}`);
  const engines = await Promise.all(chosen.map(async (name) => [name, await LOADERS[name](locale)] as const));
  return {
    prompt: [GUIDE(chosen), ...chosen.map(describeFence)].join('\n\n'),
    draw: Object.fromEntries(engines),
    fences: Object.fromEntries(engines.map(([name, draw]) => [name, (body: string) => {
      try {
        draw(body);
        return undefined;
      } catch (error) {
        // One line: it becomes a problem in the header of the report.
        return (error instanceof Error ? error.message : String(error)).split('\n')[0].trim() || 'could not be drawn';
      }
    }])),
  };
}
