import { diagramFence, sceneFence, widgetFence, type FenceBlockSchema } from '@iyulab/chat-components/fences';
import type { FigureName } from '../figures.js';

const MERMAID: Pick<FenceBlockSchema, 'lang' | 'as' | 'description' | 'example'> = {
  lang: 'mermaid',
  as: 'text',
  description: `Draws a diagram from Mermaid text. Use \`flowchart\` for steps that branch and join, \`sequenceDiagram\` for who says what to whom, \`gantt\` for tasks with dates, \`erDiagram\` for records and how they relate, \`stateDiagram-v2\` for states.

Put a label in quotes when it has brackets or punctuation in it: \`A["Oil (4 L)"]\`. Set no colours, themes, links or pictures. Up to about fifteen boxes stay readable.`,
  example: `flowchart TD
  A["Vibration above 6.3 mm/s"] --> B{"Bearing due?"}
  B -->|yes| C["Replace at night"]
  B -->|no| D["Measure again in 2 days"]`,
};

const FENCES: Record<FigureName, Pick<FenceBlockSchema, 'lang' | 'as' | 'description' | 'example'>> = {
  'u-widget': widgetFence, declart: diagramFence, mermaid: MERMAID, 'u-scene': sceneFence,
};

const SUITS: Record<FigureName, (others: readonly FigureName[]) => string> = {
  'u-widget': () => 'Numbers: a course over time, categories next to each other, the few figures a report opens with, states',
  declart: () => 'A process, a structure, causes, periods, a comparison: the meaning is declared and the picture is laid out for you',
  mermaid: (all) => (all.includes('declart') ? 'What `declart` has no kind for: steps that branch and join, messages between parties, tasks with dates, records and their relations'
    : 'A process, a structure, messages between parties, tasks with dates'),
  'u-scene': () => 'A shape or a position with its dimensions, to scale: an angle, a section, a load, a point on a calculated curve',
};

/** Which figure for what — so that a report uses each where it is strong, and none where words do better. */
export const GUIDE = (names: readonly FigureName[]): string => `## Figures in the report

A figure is a fenced code block. Use one where it shows something faster than words: usually one for each main finding, and none for what one
sentence says. Say what it shows in the text before it, with the number that matters. Draw only what the data says.

| To show | Write |
|---|---|
${names.map((name) => `| ${SUITS[name](names)} | \`${name}\` |`).join('\n')}
| Exact values to look up | a Markdown table, no fence |

Do not show the same thing twice. A figure that cannot be drawn appears as its code, so keep to the fields below.`;

export function describeFence(name: FigureName): string {
  const { lang, as, description, example } = FENCES[name];
  return `### \`${lang}\`\n\n${description}\n\nThe block holds ${as === 'json' ? 'one JSON value' : 'plain text'} and nothing else.\n\n\`\`\`${lang}\n${example}\n\`\`\``;
}
