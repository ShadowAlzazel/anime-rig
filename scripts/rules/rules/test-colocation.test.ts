import { describe, expect, it } from 'vitest';
import { createMemoryContext } from '../context';
import { testColocation } from './test-colocation';

const run = (files: Record<string, string>, allow: Record<string, string> = {}) =>
  testColocation(allow).check(createMemoryContext(files)) as ReturnType<
    typeof Array.prototype.concat
  >;

describe('test-colocation', () => {
  it('passes when every module has a test', () => {
    expect(
      run({ 'src/a.ts': '', 'src/a.test.ts': '', 'src/lib/b.ts': '', 'src/lib/b.test.ts': '' }),
    ).toEqual([]);
  });
  it('fails for a module with no test', () => {
    const v = run({ 'src/a.ts': '' });
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ file: 'src/a.ts' });
    expect(v[0].message).toContain('src/a.test.ts');
  });
  it('accepts an allowlisted module', () => {
    expect(run({ 'src/main.ts': '' }, { 'src/main.ts': 'browser entry point' })).toEqual([]);
  });
  it('ignores declaration files, test files, testing helpers, svelte files and non-src files', () => {
    expect(
      run({
        'src/x.d.ts': '',
        'src/y.testing.ts': '',
        'src/App.svelte': '',
        'scripts/tool.ts': '',
        'src/z.test.ts': '',
      }),
    ).toEqual([]);
  });
  it('fails for an allowlist entry that points at nothing', () => {
    const v = run({}, { 'src/gone.ts': 'it was removed' });
    expect(v[0].message).toContain('does not exist');
  });
  it('fails for an allowlist entry with no real reason', () => {
    expect(run({ 'src/a.ts': '' }, { 'src/a.ts': 'x' })[0].message).toContain('reason');
  });
  it('fails for a stale allowlist entry whose module now has a test', () => {
    expect(
      run({ 'src/a.ts': '', 'src/a.test.ts': '' }, { 'src/a.ts': 'no tests yet' })[0].message,
    ).toContain('stale');
  });
});
