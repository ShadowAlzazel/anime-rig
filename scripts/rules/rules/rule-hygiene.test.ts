import { describe, expect, it } from 'vitest';
import { createMemoryContext } from '../context';
import { ruleHygiene } from './rule-hygiene';

const registry = "import { a } from './rules/a';\nimport { b } from './rules/b';";
const run = (files: Record<string, string>) =>
  ruleHygiene.check(createMemoryContext(files)) as { file?: string; message: string }[];

describe('rule-hygiene', () => {
  it('passes when every rule has a test and is registered', () => {
    expect(
      run({
        'scripts/rules/registry.ts': registry,
        'scripts/rules/rules/a.ts': '',
        'scripts/rules/rules/a.test.ts': '',
        'scripts/rules/rules/b.ts': '',
        'scripts/rules/rules/b.test.ts': '',
      }),
    ).toEqual([]);
  });
  it('fails for a rule without a test', () => {
    const v = run({ 'scripts/rules/registry.ts': registry, 'scripts/rules/rules/a.ts': '' });
    expect(v).toHaveLength(1);
    expect(v[0]?.message).toContain('a.test.ts');
  });
  it('fails for a rule that is not in the registry', () => {
    const v = run({
      'scripts/rules/registry.ts': registry,
      'scripts/rules/rules/c.ts': '',
      'scripts/rules/rules/c.test.ts': '',
    });
    expect(v).toHaveLength(1);
    expect(v[0]?.message).toContain('registry');
  });
});
