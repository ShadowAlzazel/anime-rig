import { describe, expect, it } from 'vitest';
import { createMemoryContext } from '../context';
import { noConsoleLog } from './no-console-log';

const CALL = 'console' + '.log';
const run = (files: Record<string, string>) =>
  noConsoleLog.check(createMemoryContext(files)) as {
    file?: string;
    line?: number;
    message: string;
  }[];

describe('no-console-log', () => {
  it('flags console.log in src', () => {
    const v = run({ 'src/a.ts': 'const x = 1;\n' + CALL + '(x);' });
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ file: 'src/a.ts', line: 2 });
  });
  it('flags console.debug and calls inside svelte files', () => {
    expect(run({ 'src/A.svelte': '<script>console' + '.debug("x")</script>' })).toHaveLength(1);
  });
  it('allows warn and error', () => {
    expect(run({ 'src/a.ts': 'console.warn("a");\nconsole.error("b");' })).toEqual([]);
  });
  it('ignores comments, tests, and code outside src', () => {
    expect(
      run({
        'src/a.ts': '// ' + CALL + '(x) is banned',
        'src/a.test.ts': CALL + '(1)',
        'scripts/cli.ts': CALL + '(1)',
      }),
    ).toEqual([]);
  });
});
