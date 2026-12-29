/** A fenced code block, by the lines it stands on. */
export interface Fence {
  /** First word after the opening marks, lower case. `''` when there is none. */
  lang: string;
  /** Text between the marks, without the indentation or quote marks of what it stands in. */
  body: string;
  /** Index of the opening line. */
  from: number;
  /** Index of the last line that belongs to it. */
  to: number;
  /** Nothing ended it: the text stops inside. */
  open: boolean;
  /** Where the text after the opening marks starts in the opening line. */
  infoAt: number;
}

const QUOTE = /^ {0,3}> ?/;
/** The mark of a list item and the spaces its content stands after. Five spaces or more are one and indented code. */
const LIST_ITEM = /^ {0,3}(?:[-+*]|\d{1,9}[.)])(?: {1,4}(?=\S)| (?= {4})|(?= *$))/;
/** Backticks after ``` make it code in a line of text, not a fence. */
const OPENING = /^( {0,3})(?:(`{3,})(?=[^`]*$)|(~{3,}))(.*)$/;
const HEADING = /^ {0,3}#{1,6}(?:[ \t]|$)/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;

export const linesOf = (text: string): string[] => text.split(/\r\n|\n|\r/);

/**
 * Tells whether an end of `line` is a rule. Only the end that holds one mark and blanks can be, and that is found once: trying the
 * whole pattern at every mark of a long nested list takes the square of its length.
 */
function ruleIn(line: string): (rest: string) => boolean {
  let from = line.length;
  let mark = '';
  for (; from > 0; from--) {
    const c = line[from - 1];
    if (c === ' ' || c === '\t' || c === mark) continue;
    if (mark || !'-*_'.includes(c)) break;
    mark = c;
  }
  return (rest) => mark !== '' && line.length - rest.length >= from && RULE.test(rest);
}

const indentOf = (line: string): number => /^ */.exec(line)![0].length;

/** A quote, or a list item whose content is indented by so many columns. */
type Container = 'quote' | number;

/** Takes the marks and the indentation of the containers off a line, for as many of them as it goes on. */
function enter(line: string, containers: readonly Container[]): { entered: number; rest: string } {
  let rest = line;
  let entered = 0;
  for (const container of containers) {
    if (container === 'quote') {
      const mark = QUOTE.exec(rest);
      if (!mark) break;
      rest = rest.slice(mark[0].length);
    } else if (rest.trim() === '' || indentOf(rest) >= container) rest = rest.slice(container);
    else break;
    entered++;
  }
  return { entered, rest };
}

/**
 * Finds the fenced code blocks the way CommonMark does: marks of any length, tildes, and fences inside lists and quotes, which end
 * with what they stand in. Counting ``` marks would call a text that shows fences in its code cut off.
 */
export function findFences(text: string): Fence[] {
  const fences: Fence[] = [];
  const lines = linesOf(text);
  let containers: Container[] = [];
  /** The line before was text that the next line may go on with, even without the marks of its containers. */
  let paragraph = false;
  let current: { fence: Fence; marks: string; indent: number; body: string[] } | undefined;

  const end = (to: number, open: boolean) => {
    const { fence, body } = current!;
    fences.push({ ...fence, to, open, body: body.join('\n') });
    current = undefined;
  };

  lines.forEach((line, at) => {
    // A tab reaches the next column that is a multiple of four.
    const start = line.replace(/^[ \t]+/, (space) => [...space].reduce((s, c) => s + (c === '\t' ? ' '.repeat(4 - (s.length % 4)) : c), ''));
    const isRule = ruleIn(start);
    let { entered, rest } = enter(start, containers);
    if (current) {
      if (entered === containers.length) {
        const closing = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(rest)?.[1];
        if (closing && closing[0] === current.marks[0] && closing.length >= current.marks.length) end(at, false);
        else current.body.push(rest.slice(Math.min(current.indent, indentOf(rest))));
        return;
      }
      end(at - 1, false);
    }

    const begins = [QUOTE, LIST_ITEM, OPENING, HEADING].some((mark) => mark.test(rest)) || isRule(rest);
    if (entered < containers.length && paragraph && !begins && rest.trim() !== '') return;
    containers = containers.slice(0, entered);
    while (!isRule(rest)) {
      const mark = QUOTE.exec(rest) ?? LIST_ITEM.exec(rest);
      if (!mark) break;
      // An item without content yet: what follows stands one column after the mark.
      containers.push(mark[0].includes('>') ? 'quote' : mark[0].length + (mark[0].endsWith(' ') ? 0 : 1));
      rest = rest.slice(mark[0].length);
    }
    const [, own, ticks, tildes, info] = OPENING.exec(rest) ?? [];
    const marks = ticks ?? tildes;
    if (marks) {
      paragraph = false;
      const lang = info.trim().split(/\s+/)[0].toLowerCase();
      current = { fence: { lang, body: '', from: at, to: at, open: true, infoAt: line.length - info.length }, marks, indent: own.length, body: [] };
      return;
    }
    paragraph = rest.trim() !== '' && !HEADING.test(rest) && !isRule(rest) && (paragraph || indentOf(rest) < 4);
  });
  if (current) end(lines.length - 1, true);
  return fences;
}
