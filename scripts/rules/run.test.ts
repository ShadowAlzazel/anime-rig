import { describe, expect, it } from 'vitest';
import { createMemoryContext } from './context';
import { formatRuleReport, runRules } from './run';
import type { Rule } from './types';

const pass: Rule = { id: 'ok-rule', description: 'always fine', check: () => [] };
const fail: Rule = {
  id: 'bad-rule',
  description: 'always broken',
  check: async () => [
    { file: 'src/a.ts', line: 3, message: 'nope' },
    { message: 'global problem' },
  ],
};

describe('runRules / formatRuleReport', () => {
  it('runs sync and async rules and reports PASS/FAIL per rule', async () => {
    const results = await runRules(createMemoryContext({}), [pass, fail]);
    const text = formatRuleReport(results);
    expect(text).toContain('PASS  ok-rule');
    expect(text).toContain('FAIL  bad-rule');
    expect(text).toContain('src/a.ts:3: nope');
    expect(text).toContain('global problem');
    expect(text).toContain('RULES: FAIL (2 violations in 1 of 2 rules)');
  });
  it('summarises a clean run', async () => {
    expect(formatRuleReport(await runRules(createMemoryContext({}), [pass]))).toContain(
      'RULES: PASS (1 rules)',
    );
  });
});
