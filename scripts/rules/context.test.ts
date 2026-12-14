import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createFsContext, createMemoryContext } from './context';

describe('createMemoryContext', () => {
  it('lists sorted files and reads text and bytes either way', () => {
    const ctx = createMemoryContext({ 'b.txt': 'hi', 'a.bin': new Uint8Array([1, 2]) });
    expect(ctx.files).toEqual(['a.bin', 'b.txt']);
    expect(ctx.readText('b.txt')).toBe('hi');
    expect([...ctx.readBytes('b.txt')]).toEqual([104, 105]);
    expect([...ctx.readBytes('a.bin')]).toEqual([1, 2]);
    expect(ctx.readText('a.bin')).toBe('\u0001\u0002');
  });
  it('throws for a missing file', () => {
    expect(() => createMemoryContext({}).readText('x')).toThrow('no such file');
  });
});

describe('createFsContext', () => {
  it('walks the disk with forward slashes and skips node_modules, .git and dist', () => {
    const root = mkdtempSync(join(tmpdir(), 'rules-ctx-'));
    for (const d of ['src/lib', 'node_modules/x', '.git', 'dist'])
      mkdirSync(join(root, d), { recursive: true });
    writeFileSync(join(root, 'src/lib/a.ts'), 'const a = 1');
    writeFileSync(join(root, 'README.md'), '# hi');
    for (const f of ['node_modules/x/i.js', '.git/HEAD', 'dist/o.js'])
      writeFileSync(join(root, f), '');
    const ctx = createFsContext(root);
    expect(ctx.files).toEqual(['README.md', 'src/lib/a.ts']);
    expect(ctx.readText('src/lib/a.ts')).toBe('const a = 1');
    expect(ctx.readBytes('README.md')).toHaveLength(4);
  });
});
