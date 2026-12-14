import { isTestFile } from '../scan';
import type { Rule, Violation } from '../types';

/**
 * Every TypeScript module in src/ has a sibling <name>.test.ts, or is on the allowlist (with a reason).
 * Exempt: *.d.ts, *.test.ts, and *.testing.ts (test-support helpers).
 * Svelte components are not covered; keep logic in .ts modules so it can be tested.
 */
export function testColocation(allowlist: Record<string, string>): Rule {
  return {
    id: 'test-colocation',
    description: 'every src module has a sibling .test.ts file, or is on the allowlist',
    check(ctx) {
      const violations: Violation[] = [];
      const files = new Set(ctx.files);
      const modules = ctx.files.filter(
        (f) =>
          f.startsWith('src/') &&
          f.endsWith('.ts') &&
          !f.endsWith('.d.ts') &&
          !f.endsWith('.testing.ts') &&
          !isTestFile(f),
      );
      for (const file of modules) {
        if (file in allowlist) continue;
        const test = file.replace(/\.ts$/, '.test.ts');
        if (!files.has(test)) {
          violations.push({
            file,
            message:
              'no sibling test file; add ' +
              test +
              ' or add the module to scripts/rules/allowlist.ts with a reason',
          });
        }
      }
      for (const [file, reason] of Object.entries(allowlist)) {
        if (!files.has(file)) {
          violations.push({
            file,
            message: 'allowlist entry points at a file that does not exist; remove it',
          });
        } else if (reason.trim().length < 8) {
          violations.push({ file, message: 'allowlist entry needs a real reason' });
        } else if (files.has(file.replace(/\.ts$/, '.test.ts'))) {
          violations.push({
            file,
            message:
              'allowlist entry is stale: the module now has a test, remove it from the allowlist',
          });
        }
      }
      return violations;
    },
  };
}
