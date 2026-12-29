import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkReport, cleanBody, demoteBlocks, jsonFence, readReport, writeReport } from '../src/index.js';

type Case = { name: string; does: 'read' | 'write' | 'clean' | 'check' | 'demote'; input: any; expect: any; minLength?: number };
const cases: Case[] = JSON.parse(readFileSync(new URL('../contract/cases.json', import.meta.url), 'utf8'));

const fences = {
  figure: jsonFence((v) => (typeof (v as { kind?: unknown } | null)?.kind === 'string' ? undefined : 'kind is missing')),
};

const RUN: Record<Case['does'], (c: Case) => unknown> = {
  read: ({ input, expect }) => {
    const report = readReport(input) as unknown as Record<string, unknown>;
    return Object.fromEntries(Object.keys(expect).map((name) => [name, report[name] ?? null]));
  },
  write: ({ input }) => writeReport(input),
  clean: ({ input }) => cleanBody(input),
  check: ({ input, minLength = 1 }) => checkReport(input, { fences, minLength }).map((p) => p.code),
  demote: ({ input }) => demoteBlocks(input, fences),
};

describe('contract', () => {
  it.each(cases)('$does: $name', (c) => expect(RUN[c.does](c)).toEqual(c.expect));
});

describe('beyond the shared cases', () => {
  it('writing and reading again gives the same report', () => {
    const report = {
      title: 'Costs: #3 "west"', issue: '2026-12', period: { from: '2026-12-01', to: '2026-12-31' }, made: '2027-01-01T06:00:00+09:00',
      state: 'flawed' as const, problems: [{ code: 'bad-block', text: 'line\nbreak' }], sources: [{ title: '기록', url: 'https://example.com/?a=1#b' }],
      extra: { owner: 'yes', plant: '3', tags: ['a', { b: 1 }], note: ' space ', empty: '', '__proto__x': 'x' }, body: '---\nstate: ready\n---\n# Text\n',
    };
    expect(readReport(writeReport(report))).toEqual({ ...report, unread: [] });
  });

  it('a field called __proto__ is a field', () => {
    const { extra } = readReport('---\n__proto__: {"polluted": true}\n---\n');
    expect(Object.keys(extra)).toEqual(['__proto__']);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });

  it('problems are written with their code and text only', () => {
    const problems = checkReport('```figure\n{}\n```', { fences, minLength: 1 });
    expect(writeReport({ body: '', state: 'flawed', problems })).toContain('problems: [ { "code": "bad-block", "text": "figure: kind is missing" } ]');
  });

  it('refuses to write what could not be read back', () => {
    expect(() => writeReport({ body: '', made: 'yesterday' })).toThrow(/made/);
    expect(() => writeReport({ body: '', extra: { 'a b': 'x' } })).toThrow(/a b/);
  });

  it('a bad block says which fence and why', () => {
    expect(checkReport('```figure\n{}\n```', { fences, minLength: 1 })).toEqual([{ code: 'bad-block', text: 'figure: kind is missing', remake: false }]);
  });

  it('a long text is read in good time', () => {
    const text = `${'`a '.repeat(20_000)}\n${'> '.repeat(5_000)}\n${'- '.repeat(20_000)}x\n${'- '.repeat(20_000)}x -\n${'<think>'.repeat(5_000)}`;
    const start = performance.now();
    cleanBody(text);
    checkReport(text);
    readReport(text);
    expect(performance.now() - start).toBeLessThan(1_000);
  });
});
