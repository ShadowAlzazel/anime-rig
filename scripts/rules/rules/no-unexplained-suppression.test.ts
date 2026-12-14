import { describe, expect, it } from 'vitest';
import { createMemoryContext } from '../context';
import { noUnexplainedSuppression } from './no-unexplained-suppression';

const IGNORE = '@ts-' + 'ignore';
const NOCHECK = '@ts-' + 'nocheck';
const EXPECT = '@ts-expect-' + 'error';
const DISABLE = 'eslint-' + 'disable-next-line';
const run = (files: Record<string, string>) =>
  noUnexplainedSuppression.check(createMemoryContext(files)) as { message: string }[];

describe('no-unexplained-suppression', () => {
  it('bans ts-ignore and ts-nocheck', () => {
    expect(run({ 'src/a.ts': '// ' + IGNORE })[0]?.message).toContain('banned');
    expect(run({ 'src/a.ts': '// ' + NOCHECK })[0]?.message).toContain('banned');
  });
  it('requires a reason after ts-expect-error', () => {
    expect(run({ 'src/a.ts': '// ' + EXPECT })).toHaveLength(1);
    expect(run({ 'src/a.ts': '// ' + EXPECT + ' the library types are wrong here' })).toEqual([]);
  });
  it('requires a reason after eslint-disable', () => {
    expect(run({ 'src/a.ts': '// ' + DISABLE + ' no-console' })).toHaveLength(1);
    expect(run({ 'src/a.ts': '// ' + DISABLE + ' no-console -- CLI output' })).toEqual([]);
  });
  it('ignores files outside src and scripts, and the rules directory', () => {
    expect(run({ 'docs/a.ts': IGNORE, 'scripts/rules/a.ts': IGNORE })).toEqual([]);
  });
});
