const NAME = String.raw`[\w.:-]+`;

/**
 * Makes a drawing ready to stand in a page beside others: without the prologue of a file of its own, and with its ids made different from
 * theirs. The same clip or gradient name in two drawings would give the second the shape of the first.
 *
 * @returns `undefined` when the text is not an SVG.
 */
export function inlineSvg(text: string, prefix: string): string | undefined {
  const svg = /<svg[\s>][^]*<\/svg>/i.exec(text.replace(/^\uFEFF?\s*(?:<\?xml[^>]*\?>|<!--[^]*?-->|<!DOCTYPE[^>[]*>|\s)*/i, ''));
  if (!svg || svg.index !== 0) return undefined;
  const ids = new Set(Array.from(svg[0].matchAll(new RegExp(String.raw`\sid=(["'])(${NAME})\1`, 'g')), ([, , id]) => id));
  if (!ids.size) return svg[0];
  const rename = (part: string, name = NAME) => part.replace(new RegExp(`#(${name})`, 'g'), (whole, id: string) => (ids.has(id) ? `#${prefix}${id}` : whole));
  // Only marks and style sheets name ids; the words of the drawing stay as they are.
  return svg[0].replace(/<style[\s>][^]*?<\/style>|<[a-zA-Z](?:"[^"]*"|'[^']*'|[^"'>])*>/g, (part) => (/^<style/i.test(part) ? rename(part, String.raw`[\w-]+`) : part
    .replace(/(\s(?:id|aria-labelledby|aria-describedby)=)(["'])([^"']*)\2/g, (_whole, name: string, quote: string, list: string) =>
      name + quote + list.split(/\s+/).map((id) => (ids.has(id) ? prefix + id : id)).join(' ') + quote)
    .replace(/(\s(?:style|(?:xlink:)?href|fill|stroke|filter|mask|clip-path|marker(?:-\w+)?|begin|end)=)("[^"]*"|'[^']*')/g, (_whole, name: string, value: string) => name + rename(value))));
}
