import type { Rule, Violation } from '../types';

/** A rule file must have its own test and be imported by the registry, otherwise it is not really a rule. */
export const ruleHygiene: Rule = {
  id: 'rule-hygiene',
  description: 'every scripts/rules/rules/*.ts has a .test.ts and is imported in registry.ts',
  check(ctx) {
    const violations: Violation[] = [];
    const files = new Set(ctx.files);
    const registry = files.has('scripts/rules/registry.ts')
      ? ctx.readText('scripts/rules/registry.ts')
      : '';
    const ruleFiles = ctx.files.filter(
      (f) => /^scripts\/rules\/rules\/[^/]+\.ts$/.test(f) && !f.endsWith('.test.ts'),
    );
    for (const file of ruleFiles) {
      const name = file.replace(/^scripts\/rules\/rules\//, '').replace(/\.ts$/, '');
      if (!files.has(file.replace(/\.ts$/, '.test.ts'))) {
        violations.push({ file, message: 'rule has no ' + name + '.test.ts' });
      }
      if (!registry.includes("'./rules/" + name + "'")) {
        violations.push({ file, message: 'rule is not imported in scripts/rules/registry.ts' });
      }
    }
    return violations;
  },
};
