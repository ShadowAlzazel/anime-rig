import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { RuleContext } from './types';

const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage', '.svelte-kit']);

function walk(dir: string, root: string, out: string[]): void {
  for (const entry of readdirSync(dir)) {
    if (IGNORED_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, root, out);
    else out.push(relative(root, full).split(sep).join('/'));
  }
}

/** A context over the real repo on disk. */
export function createFsContext(root: string): RuleContext {
  const files: string[] = [];
  walk(root, root, files);
  files.sort();
  return {
    files,
    readText: (path) => readFileSync(join(root, path), 'utf8'),
    readBytes: (path) => new Uint8Array(readFileSync(join(root, path))),
  };
}

/** A context over an in-memory file map, for rule tests. */
export function createMemoryContext(fileMap: Record<string, string | Uint8Array>): RuleContext {
  const files = Object.keys(fileMap).sort();
  const get = (path: string) => {
    const value = fileMap[path];
    if (value === undefined) throw new Error('no such file in memory context: ' + path);
    return value;
  };
  return {
    files,
    readText: (path) => {
      const v = get(path);
      return typeof v === 'string' ? v : new TextDecoder().decode(v);
    },
    readBytes: (path) => {
      const v = get(path);
      return typeof v === 'string' ? new TextEncoder().encode(v) : v;
    },
  };
}
