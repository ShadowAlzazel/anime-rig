/** Shared helpers for rules that scan source text. */

/** Rule implementations (and their tests) mention the banned patterns on purpose, so they are not scanned. */
export const META_DIR = 'scripts/rules/';

export function isSourceFile(path: string): boolean {
  return /\.(ts|svelte|js)$/.test(path) && !path.endsWith('.d.ts');
}

export function isTestFile(path: string): boolean {
  return /\.test\.ts$/.test(path);
}

/** Yields [lineNumber, lineText] with 1-based line numbers. */
export function* lines(text: string): Generator<[number, string]> {
  const all = text.split('\n');
  for (let i = 0; i < all.length; i++) yield [i + 1, all[i] ?? ''];
}

/** True when the line is only a comment (so a banned word inside prose does not trip code rules). */
export function isCommentLine(line: string): boolean {
  const t = line.trim();
  return t.startsWith('//') || t.startsWith('*') || t.startsWith('/*');
}
