import { describe, expect, it } from 'vitest';
import { isCommentLine, isSourceFile, isTestFile, lines } from './scan';

describe('scan helpers', () => {
  it('recognises source and test files', () => {
    expect(isSourceFile('src/a.ts')).toBe(true);
    expect(isSourceFile('src/A.svelte')).toBe(true);
    expect(isSourceFile('src/a.d.ts')).toBe(false);
    expect(isSourceFile('README.md')).toBe(false);
    expect(isTestFile('src/a.test.ts')).toBe(true);
    expect(isTestFile('src/a.ts')).toBe(false);
  });
  it('numbers lines from 1', () => {
    expect([...lines('a\nb')]).toEqual([
      [1, 'a'],
      [2, 'b'],
    ]);
  });
  it('detects comment lines', () => {
    expect(isCommentLine('  // x')).toBe(true);
    expect(isCommentLine(' * x')).toBe(true);
    expect(isCommentLine('const a = 1; // x')).toBe(false);
  });
});
