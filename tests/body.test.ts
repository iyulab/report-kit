import { expect, it } from 'vitest';
import { bodyFor } from '../src/viewer/body.js';

const SOURCES = [{ title: 'A', url: 'https://example.com/a', note: 'p. 3' }, { title: 'B' }];
const plain = (body: string) => bodyFor(body, 'Title', SOURCES).value;

it('takes the numbers of sources out of the text and gives them in their place', () => {
  const { value, refs } = bodyFor('Up[1]. Down [1][2].', 'Title', SOURCES);
  expect(value).toBe('Up. Down .');
  expect(refs.map(({ endIndex, label, sources }) => [endIndex, label, sources[0].title])).toEqual([[2, '1', 'A'], [9, '1', 'A'], [9, '2', 'B']]);
  expect(refs[0].sources[0]).toEqual({ type: 'web', title: 'A', url: 'https://example.com/a', snippet: 'p. 3' });
  expect(refs[2].sources[0].type).toBe('document');
});

it('leaves what only looks like one', () => {
  for (const text of ['a [3] b', 'a [0] b', '[1](https://example.com)', '[1]: https://example.com', '[1][name]', '`a[1]`', '``a` [1]``', '\\[1]', '```\na[1]\n```', '~~~js\na[2]\n~~~']) {
    expect(plain(text), text).toBe(text);
  }
  expect(plain('`x` [1] `y[1]`')).toBe('`x`  `y[1]`');
});

it('counts places without the characters the viewer drops', () => {
  expect(bodyFor('a\u200Bb[1]', 'Title', SOURCES)).toMatchObject({ value: 'ab', refs: [{ endIndex: 2 }] });
});

it('keeps an emoji made of several together', () => {
  expect(bodyFor('👨\u200D👩\u200D👧[1]', 'Title', SOURCES)).toMatchObject({ value: '👨\u200D👩\u200D👧', refs: [{ endIndex: 8 }] });
});

it('drops a first heading that repeats the title, and only that', () => {
  expect(plain('\n# **Title** #\n\ntext')).toBe('\ntext');
  expect(plain('# Other\n\n# Title')).toBe('# Other\n\n# Title');
  expect(plain('Title\n')).toBe('Title\n');
});
