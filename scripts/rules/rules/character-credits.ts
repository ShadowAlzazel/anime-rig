import type { Rule, Violation } from '../types';

/**
 * Each assets/characters/<name>/ folder holds a PSD and a CREDITS.md saying who made the art and under what
 * terms. This is how "no copyrighted art" gets checked: provenance is written down next to every asset.
 */
export const characterCredits: Rule = {
  id: 'character-credits',
  description: 'each assets/characters/<name>/ has a .psd and a non-empty CREDITS.md',
  check(ctx) {
    const violations: Violation[] = [];
    const dirs = new Set<string>();
    for (const file of ctx.files) {
      const m = /^assets\/characters\/([^/]+)\//.exec(file);
      if (m) dirs.add(m[1] as string);
    }
    for (const name of [...dirs].sort()) {
      const base = 'assets/characters/' + name + '/';
      const inDir = ctx.files.filter((f) => f.startsWith(base));
      if (!inDir.some((f) => f.toLowerCase().endsWith('.psd'))) {
        violations.push({ file: base, message: 'character folder has no .psd file' });
      }
      const credits = base + 'CREDITS.md';
      if (!inDir.includes(credits)) {
        violations.push({
          file: base,
          message: 'missing CREDITS.md (who made it, and under what licence)',
        });
      } else if (ctx.readText(credits).trim().length < 20) {
        violations.push({
          file: credits,
          message: 'CREDITS.md is too short to state an author and a licence',
        });
      }
    }
    return violations;
  },
};
