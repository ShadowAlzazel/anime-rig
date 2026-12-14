import { describe, expect, it } from 'vitest';
import { createMemoryContext } from '../context';
import { todoIssueTag } from './todo-issue-tag';

// Built by concatenation so this test file does not trip the rule it tests.
const MARK = 'TO' + 'DO';
const run = (files: Record<string, string>) =>
  todoIssueTag.check(createMemoryContext(files)) as {
    file?: string;
    line?: number;
    message: string;
  }[];

describe('todo-issue-tag', () => {
  it('accepts a tagged marker', () => {
    expect(run({ 'src/a.ts': '// ' + MARK + '(#12): later\nconst a = 1;' })).toEqual([]);
  });
  it('flags an untagged marker with file and line', () => {
    const v = run({ 'src/a.ts': 'const a = 1;\n// ' + MARK + ' fix this' });
    expect(v).toEqual([
      { file: 'src/a.ts', line: 2, message: MARK + ' needs an issue tag, e.g. ' + MARK + '(#12)' },
    ]);
  });
  it('flags FIXME and HACK too', () => {
    expect(run({ 'src/a.ts': '// FIX' + 'ME x\n// HA' + 'CK y' })).toHaveLength(2);
  });
  it('flags a marker with a non-numeric tag', () => {
    expect(run({ 'scripts/x.ts': '// ' + MARK + '(later)' })).toHaveLength(1);
  });
  it('does not scan the rules directory or non-source files', () => {
    expect(
      run({ 'scripts/rules/x.ts': '// ' + MARK, 'README.md': MARK, 'assets/a.txt': MARK }),
    ).toEqual([]);
  });
});
